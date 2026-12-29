/** Neither the pane nor the cards beside it get narrower than this. */
const LEAST=320;
const HALF=0.5;

/** Whether the names of the buttons fit beside their icons, with room left for the title. Letters are estimated, wide ones as a full square. */
export function namesFit(names:readonly string[],width:number){
  const name=(text:string)=>[...text].reduce((sum,letter)=>sum+(letter>"\u2e80"?12:7.5),0);
  return names.reduce((sum,text)=>sum+name(text)+40,90)<=width;
}

/** The part of the screen a pane takes: the chosen one as far as this screen has room for it, half of it by default. */
export function paneShare(chosen:number|undefined,frame:number){
  const least=Math.min(HALF,LEAST/Math.max(frame,1));
  return Math.min(1-least,Math.max(least,chosen??HALF));
}
