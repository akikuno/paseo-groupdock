import {defineSettings} from "@getpaseo/plugin";
import {z} from "zod";

/** Colours of a page. The syntax colours of a code block are Paseo's own, so a block keeps the background they are made for. */
export type Page={background:string,text:string,muted:string,link:string,tint:string,line:string,selection:string};
export const PAGES:Record<"light"|"sepia"|"green"|"dark",Page>={
  light:{background:"#ffffff",text:"#1c1c1c",muted:"#5f6368",link:"#0b5cad",tint:"#f1f3f4",line:"#d5d8db",selection:"rgba(11,92,173,.22)"},
  sepia:{background:"#f8f4ea",text:"#3d3831",muted:"#6a6156",link:"#87481d",tint:"#efe9db",line:"#ddd5c4",selection:"rgba(135,72,29,.18)"},
  green:{background:"#eef5ee",text:"#2d352f",muted:"#566259",link:"#1b5875",tint:"#e2ece3",line:"#cad8cc",selection:"rgba(27,88,117,.18)"},
  dark:{background:"#121212",text:"#d6d6d6",muted:"#a0a0a0",link:"#8ab8f0",tint:"#242424",line:"#3d3d3d",selection:"rgba(138,184,240,.3)"}
};
/** Latin letters come from the first font, Japanese ones from the first that has them. Named fonts are what tells whether a device has the kind. */
export const FONTS={
  sans:{needs:null,css:`"BIZ UDPGothic","Hiragino Sans","Noto Sans CJK JP","Noto Sans JP","Yu Gothic UI",sans-serif`},
  serif:{needs:null,css:`Charter,Cambria,"BIZ UDPMincho","Hiragino Mincho ProN","Noto Serif CJK JP","Noto Serif JP","Yu Mincho",serif`},
  rounded:{needs:["Hiragino Maru Gothic ProN","HGMaruGothicMPRO"],css:`"Hiragino Maru Gothic ProN",HGMaruGothicMPRO,sans-serif`},
  textbook:{needs:["UD Digi Kyokasho NP-R","UD Digi Kyokasho NP","YuKyokasho"],css:`"UD Digi Kyokasho NP-R","UD Digi Kyokasho NP",YuKyokasho,serif`},
  mono:{needs:null,css:`"BIZ UDGothic",Consolas,Menlo,"Noto Sans Mono CJK JP",monospace`}
} as const;
/** Text sizes in px. The page is laid out for the usual one and scaled. */
export const SIZES=[12,13,15,17,19,22,25,29,34];
const USUAL=15;
export const LINES={normal:null,wide:1.7,wider:2.05} as const;
export const MARGINS={normal:28,wide:"8%",wider:"16%"} as const;
const spacing=z.enum(["normal","wide","wider"]);

export const readerSettings=defineSettings({id:"markdown-reader",scope:"device",version:1,schema:z.object({
  page:z.enum(["auto","light","sepia","green","dark"]).default("auto"),
  font:z.enum(["default","sans","serif","rounded","textbook","mono"]).default("default"),
  size:z.number().min(SIZES[0]).max(SIZES[SIZES.length-1]).default(USUAL),
  lines:spacing.default("normal"),margins:spacing.default("normal")
})});
export type Look=z.output<typeof readerSettings.schema>;
export const USUAL_LOOK:Look=readerSettings.schema.parse({});

/** The next size up or down, or null at the end. */
export function nextSize(size:number,step:1|-1):number|null{
  return (step>0?SIZES.find(s=>s>size):SIZES.findLast(s=>s<size))??null;
}

/** Paseo's Markdown takes no colours or fonts, but renders plain headings, paragraphs and tables, with styles only a rule marked important beats. */
export function readerCss(scope:string,look:Look):string{
  const rule=(tags:string,style:string)=>`${scope} ${tags}{${style}}\n`;
  let css="";
  if(look.size!==USUAL)css+=`${scope}{zoom:${look.size/USUAL}}\n`;
  if(look.font!=="default")css+=rule(":is(h1,h2,h3,h4,h5,h6,p,ul,ol,blockquote,table,th,td)",`font-family:${FONTS[look.font].css}!important`);
  const line=LINES[look.lines];
  if(line)css+=rule(":is(p,ul,ol,blockquote,table)",`line-height:${line}!important`);
  if(look.page!=="auto"){
    const {text,muted,link,tint,line,selection}=PAGES[look.page];
    css+=rule(":is(h1,h2,h3,h4,h5,h6,p,ul,ol,blockquote,table,th,td)",`color:${text}!important`)
      +rule(":is(strong,em,s)","color:inherit!important;text-decoration-color:currentColor!important")
      +rule('li>span[style*="color"]',`color:${muted}!important`)
      +rule("a",`color:${link}!important;text-decoration:underline!important`)
      +rule("code",`color:${text}!important;background-color:${tint}!important`)
      +rule("a code","color:inherit!important")
      +rule("blockquote",`background-color:${tint}!important;border-color:${line}!important`)
      +rule("blockquote svg *",`stroke:${muted}!important`)
      +rule("th",`background-color:${tint}!important`)
      +rule("tr","background-color:transparent!important")
      +rule(":is(table,th,td,hr)",`border-color:${line}!important`)
      +rule(".enrm-text",`--enrm-selection-bg:${selection}!important`);
  }
  return css;
}
