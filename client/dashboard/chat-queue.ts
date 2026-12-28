// FlatList renders rows beyond the viewport. Let those rows lay out their
// headers, but wait for visibility before mounting the native chat surface.
type Job={row:number,index:number,load:()=>void};
/** One queue for the life of the grid: jobs name their row, so a new column count needs no new queue. */
export function createChatQueue(){
  const pending=new Set<Job>();
  // Before the first viewability event, only the first row can start.
  let visible=new Set([0]);
  let timer:ReturnType<typeof setTimeout>|undefined;

  function next(){
    let first:Job|undefined;
    for(const job of pending){
      if(visible.has(job.row) && (!first || job.index<first.index)) first=job;
    }
    return first;
  }
  function schedule(){
    if(!next()){
      if(timer!==undefined) clearTimeout(timer);
      timer=undefined;
    }else if(timer===undefined){
      // Yield to the header press and layout, then start one chat per turn.
      timer=setTimeout(()=>{
        timer=undefined;
        const job=next();
        if(!job)return;
        pending.delete(job);
        job.load();
        schedule();
      },32);
    }
  }
  return {
    /** `row` is the grid row of the card, `index` its place among all cards: earlier cards load first. */
    enqueue(row:number,index:number,load:()=>void){
      const job={row,index,load};
      pending.add(job);
      schedule();
      return ()=>{pending.delete(job);schedule()};
    },
    /** The list's items are its rows. */
    onViewableItemsChanged({viewableItems}:{viewableItems:readonly {index:number|null}[]}){
      visible=new Set(viewableItems.flatMap(v=>v.index==null?[]:[v.index]));
      schedule();
    }
  };
}
