// FlatList renders rows beyond the viewport. Let those rows lay out their
// headers, but wait for visibility before mounting the native chat surface.
type Job={row:number,index:number,load:()=>void};
/**
 * One queue for the life of the grid: jobs name their row, so a new column count needs no new queue.
 * The top card starts alone, to be readable first. `together` starts the other visible ones at once: a browser
 * draws and measures them in one go, where one by one takes longer altogether. Otherwise they start one per turn.
 */
export function createChatQueue(together=false){
  const pending=new Set<Job>();
  // Before the first viewability event, only the first row can start.
  let visible=new Set([0]);
  let timer:ReturnType<typeof setTimeout>|undefined;
  /** The first chat, until it is there. The others wait for it. */
  let starting:Job|undefined;
  let led=false;
  let paused=false;

  function next(){
    if(starting||paused)return;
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
        if(!led){
          led=true;
          starting=job;
          pending.delete(job);
          job.load();
        }else for(const each of together?[...pending].filter(j=>visible.has(j.row)):[job]){
          pending.delete(each);
          each.load();
        }
        schedule();
      },32);
    }
  }
  function finish(job:Job){
    pending.delete(job);
    if(starting===job)starting=undefined;
    schedule();
  }
  return {
    // Keep existing composers mounted. Only defer the next batch of chat renders.
    setPaused(value:boolean){
      paused=value;
      schedule();
    },
    /**
     * `row` is the grid row of the card, `index` its place among all cards: earlier cards load first.
     * Once loaded, the card calls the returned function when the next one may start, or when it goes away.
     */
    enqueue(row:number,index:number,load:()=>void){
      const job={row,index,load};
      pending.add(job);
      schedule();
      return ()=>finish(job);
    },
    /** The list's items are its rows. */
    onViewableItemsChanged({viewableItems}:{viewableItems:readonly {index:number|null}[]}){
      visible=new Set(viewableItems.flatMap(v=>v.index==null?[]:[v.index]));
      // Scrolled away: the cards now on the screen do not wait for it.
      if(starting&&!visible.has(starting.row))starting=undefined;
      schedule();
    }
  };
}
