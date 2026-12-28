import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {Animated,PanResponder,Text,View,type ViewProps,type ViewStyle} from "react-native";
import {Icon} from "@getpaseo/plugin/client/ui";
import type {PluginTheme} from "@getpaseo/plugin";
import {useT} from "../i18n";
import {CAN_HOVER,swallowNextClick,useEscapeKey} from "../web";

type Rect={x:number,y:number,width:number,height:number};
export type Drop={key:string,over:string,after:boolean};
/** Travel that turns a press on a card's title into a drag. */
const THRESHOLD=5;
/** Height of the bands at the top and bottom of the list that scroll it, and the step per tick. */
const EDGE=70,STEP=22,TICK=30;
const web=(style:object)=>style as ViewStyle;

/**
 * Drags a card by its title row (mouse) or grip (touch). The responder sits on the frame around the list, because
 * the list may unmount the dragged card while it scrolls. Cards are measured in window coordinates as the drag runs.
 */
export function useCardDrag({enabled,vertical,drop,scrollBy}:{
  enabled:boolean,
  /** One column: cards are dropped above or below another instead of beside it. */
  vertical:boolean,
  drop:(drop:Drop)=>void,
  scrollBy:(distance:number)=>void
}){
  const t=useT();
  const live=useRef({enabled,vertical,drop,scrollBy});
  live.current={enabled,vertical,drop,scrollBy};
  const cards=useRef(new Map<string,View>()).current;
  const rects=useRef(new Map<string,Rect>()).current;
  const frame=useRef<View>(null);
  const bounds=useRef<Rect>({x:0,y:0,width:0,height:0});
  const pressed=useRef<string|null>(null);
  /** The frame holds the pointer from the start of a drag until it is let go, also after Escape ended the drag. */
  const held=useRef(false);
  const session=useRef<{key:string,x:number,y:number,ticks:number,timer:ReturnType<typeof setInterval>,target:Drop|null}|null>(null);
  const position=useRef(new Animated.ValueXY()).current;
  const [dragging,setDragging]=useState<string|null>(null);
  const [target,setTarget]=useState<Drop|null>(null);
  const [locked,setLocked]=useState(false);

  const actions=useMemo(()=>{
    function measure(){
      frame.current?.measureInWindow((x,y,width,height)=>{bounds.current={x,y,width,height}});
      for(const key of rects.keys())if(!cards.has(key))rects.delete(key);
      for(const [key,card] of cards)card.measureInWindow((x,y,width,height)=>{if(width&&cards.has(key))rects.set(key,{x,y,width,height})});
    }
    function update(){
      const s=session.current;
      if(!s)return;
      position.setValue({x:s.x-bounds.current.x+12,y:s.y-bounds.current.y+12});
      let over:string|null=null,near=Infinity;
      for(const [key,r] of rects){
        const dx=Math.max(r.x-s.x,0,s.x-r.x-r.width),dy=Math.max(r.y-s.y,0,s.y-r.y-r.height);
        const distance=dx*dx+dy*dy;
        if(distance<near){near=distance;over=key}
      }
      const r=over===null?undefined:rects.get(over);
      const after=!!r&&(live.current.vertical?s.y>r.y+r.height/2:s.x>r.x+r.width/2);
      const next=over===null||over===s.key?null:{key:s.key,over,after};
      if(next?.over===s.target?.over&&next?.after===s.target?.after)return;
      s.target=next;
      setTarget(next);
    }
    function tick(){
      const s=session.current;
      if(!s)return;
      const {y,height}=bounds.current;
      if(height){
        if(s.y<y+EDGE)live.current.scrollBy(-STEP);
        else if(s.y>y+height-EDGE)live.current.scrollBy(STEP);
      }
      if(++s.ticks%3===0){measure();update()}
    }
    function end(commit:boolean){
      pressed.current=null;
      setLocked(false);
      const s=session.current;
      if(!s)return;
      clearInterval(s.timer);
      session.current=null;
      setDragging(null);setTarget(null);
      if(commit&&s.target)live.current.drop(s.target);
    }
    /** The pointer is let go: the click that follows must not press what lies under it, whether or not the drag still ran. */
    function release(commit:boolean){
      if(held.current)swallowNextClick();
      held.current=false;
      end(commit);
    }
    const responder=PanResponder.create({
      // Runs before the handle below it, which then says which card is pressed.
      // A grip that left the list while pressed never reports its release; a new press ends that lock.
      onStartShouldSetPanResponderCapture:()=>{
        pressed.current=null;
        if(!session.current)setLocked(false);
        return false;
      },
      onMoveShouldSetPanResponderCapture:(_,g)=>live.current.enabled&&pressed.current!==null
        &&Math.max(Math.abs(g.dx),Math.abs(g.dy))>THRESHOLD,
      onPanResponderGrant:(_,g)=>{
        const key=pressed.current;
        if(key===null)return;
        held.current=true;
        measure();
        session.current={key,x:g.moveX||g.x0,y:g.moveY||g.y0,ticks:0,target:null,timer:setInterval(tick,TICK)};
        setLocked(true);setDragging(key);
      },
      onPanResponderMove:(_,g)=>{
        const s=session.current;
        if(!s)return;
        s.x=g.moveX;s.y=g.moveY;
        update();
      },
      onPanResponderTerminationRequest:()=>false,
      onPanResponderRelease:()=>release(true),
      onPanResponderTerminate:()=>release(false)
    });
    return {end,handlers:responder.panHandlers};
  },[cards,rects,position]);
  useEffect(()=>()=>{
    if(session.current)clearInterval(session.current.timer);
    session.current=null;
  },[]);
  // The order can no longer be arranged (another sort, a single card, the list gone): let go of the card.
  useEffect(()=>{if(!enabled)actions.end(false)},[enabled,actions]);
  useEscapeKey(dragging!==null,()=>actions.end(false));

  const press=(key:string)=>()=>{pressed.current=key;return false};
  /** For a card's title row. Only with a mouse: a finger there scrolls the list. */
  const row=(key:string):ViewProps=>enabled&&CAN_HOVER
    ?{onStartShouldSetResponderCapture:press(key),style:web({cursor:dragging?"grabbing":"grab",userSelect:"none"})}:{};
  const grip=(key:string,color:string,touch:boolean):ReactNode=>enabled
    ?<View accessibilityLabel={t("cards.drag")} onStartShouldSetResponderCapture={press(key)}
      onStartShouldSetResponder={()=>true} onResponderGrant={()=>setLocked(true)}
      onResponderRelease={()=>setLocked(false)} onResponderTerminate={()=>{if(!session.current)setLocked(false)}}
      style={web({width:touch?34:18,height:touch?42:28,alignItems:"center",justifyContent:"center",cursor:"grab",touchAction:"none"})}>
      <Icon name="GripVertical" size={touch?18:14} color={color}/>
    </View>:null;
  // One callback per card for as long as it is listed, so a render does not detach and attach every card.
  const refs=useRef(new Map<string,(view:View|null)=>void>()).current;
  const card=(key:string)=>{
    let ref=refs.get(key);
    if(!ref){
      ref=view=>{
        if(view)cards.set(key,view);
        else{
          cards.delete(key);
          if(refs.get(key)===ref)refs.delete(key);
        }
      };
      refs.set(key,ref);
    }
    return ref;
  };
  return {dragging,target,locked,frame,row,grip,handlers:actions.handlers,position,card};
}

/** Where the card would land: a bar on that side of the card it is dropped beside. */
export function DropBar({after,vertical,color}:{after:boolean,vertical:boolean,color:string}){
  const side=vertical?{left:5,right:5,height:4,...(after?{bottom:-2}:{top:-2})}
    :{top:5,bottom:5,width:4,...(after?{right:-2}:{left:-2})};
  return <View testID="drop-bar" pointerEvents="none" style={{position:"absolute",borderRadius:2,backgroundColor:color,zIndex:1,...side}}/>;
}

/** Follows the pointer: the card's name and what letting go would do. */
export function DragLabel({position,name,effect,theme}:{position:Animated.ValueXY,name:string,effect:string,theme:PluginTheme}){
  const c=theme.colors;
  return <Animated.View testID="drag-label" pointerEvents="none" style={{position:"absolute",left:0,top:0,zIndex:4,maxWidth:320,
    transform:position.getTranslateTransform(),backgroundColor:c.surface2,borderWidth:1,borderColor:c.foregroundMuted,borderRadius:8,paddingHorizontal:12,paddingVertical:8,gap:2}}>
    <Text numberOfLines={1} style={{color:c.foreground,fontSize:14,fontWeight:"700"}}>{name}</Text>
    <Text style={{color:c.foregroundMuted,fontSize:12}}>{effect}</Text>
  </Animated.View>;
}
