export function rank(a: {status:string, attentionReason:string|null}, next?:number) {
  if (a.attentionReason === "permission") return 0;
  if (a.status === "error") return 1;
  if (a.status === "running") return 2;
  if (a.status === "initializing") return 3;
  if (a.attentionReason === "error") return 1;
  if (next) return 3.5;
  if (a.status === "closed") return 6;
  return a.attentionReason === "finished" ? 4 : 5;
}

export function percent(used?:number, max?:number) {
  if (used == null || max == null || !Number.isFinite(used) || !Number.isFinite(max)
      || used < 0 || max <= 0) return null;
  return Math.round(100 * used / max);
}

export function statusFilter(state:number){
  if(state===1)return 1; // error
  if(state<4)return 2; // permission, running, initializing or scheduled
  return 3;
}

const labels = ["permission","error","running","starting","replied","idle","closed"] as const;
/** The translation key of a state. */
export function statusLabel(state:number){
  return `cards.states.${state===3.5?"scheduled":labels[state]}` as const;
}
