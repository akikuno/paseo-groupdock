import {readFileSync} from "node:fs";
const texts=JSON.parse(readFileSync(new URL("../client/locales/ja.json",import.meta.url),"utf8"));

/** The Japanese text of a key, as `useT` gives it in the app. */
export function ja(key,values={}){
  const text=key.split(".").reduce((at,part)=>at?.[part],texts);
  if(typeof text!=="string")throw new Error("No Japanese text for "+key);
  return text.replace(/{{(\w+)}}/g,(_,name)=>String(values[name]));
}
