import {useEffect,useRef,type RefObject} from "react";
import {Platform,type View} from "react-native";

/** The part used here of what a ref gives in React Native: https://reactnative.dev/docs/nodes */
export type Element={
  readonly tagName:string,readonly id:string,readonly children:ArrayLike<Element>,readonly isConnected:boolean,
  setNativeProps(props:{nestedScrollEnabled:boolean}):void
};
/** Back off while history loads. Stop polling an error screen until the user touches it again. */
const FIRST=50,LONGEST=1000,LIMIT=20000;
/** Paseo's message list. The composer can already show its own queue while history is loading. */
const HISTORY_ID="agent-chat-scroll-native-virtualized";

/** Everything in a chat that scrolls, without what scrolls inside of it. */
export function scrollers(parent:Element,found:Element[]=[]):Element[]{
  for(const child of Array.from(parent.children??[])){
    // Android gives lists that scroll sideways the same name; the setting does nothing to them here.
    if(child.tagName==="RN:ScrollView")found.push(child);
    else scrollers(child,found);
  }
  return found;
}

/**
 * Android, for a conversation inside a list that scrolls up and down as well. The outer list is asked first who takes a
 * swipe and takes it, unless the inner one takes part in nested scrolling. Paseo leaves that off for its messages, since
 * nothing scrolls around them on its own screens, so it is turned on here. This has to happen before the finger comes
 * down: JavaScript cannot stop the outer list in time once it moves. A swipe that goes on at the end of the messages
 * scrolls the outer list. iOS and browsers give the inner list its swipes by themselves.
 *
 * Returns what to call when a touch begins, as Paseo mounts the messages anew after an error.
 */
export function useOwnSwipes(chat:RefObject<View|null>,on:boolean):(()=>void)|undefined{
  const needed=on&&Platform.OS==="android";
  const touch=useRef<(()=>void)|undefined>(undefined);
  useEffect(()=>{
    if(!needed)return;
    const prepared=new WeakSet<Element>();
    let messages:Element|undefined,timer:ReturnType<typeof setTimeout>|undefined;
    const look=(wait=FIRST,left=LIMIT)=>{
      if(messages?.isConnected)return;
      if(!chat.current)return;
      // Prepare unnamed lists too, so a changed nativeID cannot disable swiping.
      // Only a known message list can end the search early.
      for(const list of scrollers(chat.current as unknown as Element)){
        if(!prepared.has(list)){
          list.setNativeProps({nestedScrollEnabled:true});
          prepared.add(list);
        }
        if(list.id===HISTORY_ID)messages=list;
      }
      if(messages?.isConnected||timer!==undefined||left<=0)return;
      const delay=Math.min(wait,left);
      timer=setTimeout(()=>{
        timer=undefined;
        look(Math.min(wait*2,LONGEST),left-delay);
      },delay);
    };
    touch.current=look;
    look();
    return ()=>{touch.current=undefined;clearTimeout(timer)};
  },[chat,needed]);
  return needed?()=>touch.current?.():undefined;
}
