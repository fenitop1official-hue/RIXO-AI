type CacheEntry={entryAt:number};
type Hold={until:number;message:string};
export class ScanCache<T extends CacheEntry>{
  private results=new Map<string,T>();
  private holds=new Map<string,Hold>();
  private globalHold:Hold|null=null;
  read(id:string,now:number){const r=this.results.get(id);if(r&&r.entryAt>now)return r;if(r)this.results.delete(id);return null}
  save(id:string,result:T){this.results.delete(id);this.results.set(id,result);this.holds.delete(id);while(this.results.size>64)this.results.delete(this.results.keys().next().value!)}
  blocked(id:string,now:number){if(this.globalHold){if(this.globalHold.until>now)return this.globalHold;this.globalHold=null}const h=this.holds.get(id);if(h&&h.until>now)return h;if(h)this.holds.delete(id);return null}
  hold(id:string,status:number,now:number,message:string){
    if(status===401||status===403)return;
    const h={until:now+(status===429?60000:status===422?20000:10000),message};
    if(status===429)this.globalHold=h;else this.holds.set(id,h)
  }
  clear(){this.results.clear();this.holds.clear();this.globalHold=null}
}
