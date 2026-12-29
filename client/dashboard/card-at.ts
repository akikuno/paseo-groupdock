/** Which card a phone shows: the one being read while it is listed, otherwise the one that took its place. */
export function cardAt(keys:readonly string[],reading:string|null,last:number){
  const at=reading===null?-1:keys.indexOf(reading);
  return at>=0?at:Math.max(0,Math.min(last,keys.length-1));
}
