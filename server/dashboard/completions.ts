import {homedir} from "node:os";
import {join} from "node:path";
// The SDK targets Node 20. SQLite is an optional built-in on newer hosts.
interface DatabaseSync {
  exec(sql:string):void;
  prepare(sql:string):{get(id:string):{finished:unknown}|undefined};
  close():void;
}
type SqliteModule={DatabaseSync:new(path:string,options:{readOnly:true})=>DatabaseSync};

// Paseo 0.22.4 keeps turn metrics on the final assistant row. Use the
// scope + item_type index for pre-plugin history. Do not fetch message bodies.
export function readFinalReplies(db:DatabaseSync,ids:readonly string[]){
  const query=db.prepare(`
    SELECT json_extract(row,'$.timestamp') AS finished
    FROM timeline_rows
    WHERE scope_id=(SELECT id FROM timeline_scopes WHERE agent_id=? AND subagent_id IS NULL)
      AND retired_by IS NULL AND item_type='assistant_message'
      AND json_array_length(row,'$.turnMetrics')>0
    ORDER BY seq_start DESC LIMIT 1`);
  const times=new Map<string,number>();
  for(const id of ids){
    const value=query.get(id)?.finished;
    const time=typeof value==="string"?Date.parse(value):NaN;
    if(Number.isFinite(time)) times.set(id,time);
  }
  return times;
}

export function previousCompletions(ids:readonly string[]){
  let db:DatabaseSync|undefined;
  try{
    const sqlite=process.getBuiltinModule("node:sqlite") as SqliteModule|undefined;
    if(!sqlite)return new Map<string,number>();
    db=new sqlite.DatabaseSync(join(process.env.PASEO_HOME||join(homedir(),".paseo"),"paseo.db"),{readOnly:true});
    db.exec("PRAGMA query_only=ON");
    return readFinalReplies(db,ids);
  }catch{
    // Older hosts or a changed schema can still use completion hooks and notifications.
    return new Map<string,number>();
  }finally{db?.close()}
}
