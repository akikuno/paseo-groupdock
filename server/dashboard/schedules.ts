import {readFile,readdir} from "node:fs/promises";
import {homedir} from "node:os";
import {join} from "node:path";

// Paseo 0.22.4 stores one schedule per file. Only send IDs and times to the UI.
export async function upcomingRuns(dir=join(process.env.PASEO_HOME || join(homedir(),".paseo"),"schedules")) {
  const times = new Map<string,number>();
  const files = await readdir(dir).catch(error=>{
    if(error.code==="ENOENT") return [];
    throw error;
  });
  for(const file of files) {
    if(!file.endsWith(".json")) continue;
    try {
      const s = JSON.parse(await readFile(join(dir,file),"utf8"));
      const id = s?.target?.agentId;
      const time = Date.parse(s?.nextRunAt);
      if(s?.expiresAt && Date.parse(s.expiresAt)<time) continue;
      if(s?.status==="active" && s.target?.type==="agent" && typeof id==="string"
          && time>Date.now() && time<(times.get(id)??Infinity)) times.set(id,time);
    } catch(error) {
      if(error instanceof SyntaxError || (error as NodeJS.ErrnoException).code==="ENOENT") continue;
      throw error;
    }
  }
  return [...times];
}
