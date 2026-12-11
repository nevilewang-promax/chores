import type {HomeState, Item} from './api'

export const slotNames:Record<string,string> = {floor:'地面', wall:'墙面', shelf:'置物架', plant:'绿植角', lamp:'灯具位'}
const visualNames:Record<string,string> = {'welcome-mat':'欢迎地垫','wall-print':'植物挂画','small-plant':'小盆栽','table-lamp':'桌灯',books:'书籍',rug:'编织地毯'}
export function itemName(item:Item) {return visualNames[item.id] || item.title}

export function Furniture({id}:{id:string}) {
  return <span aria-hidden="true" className={'furniture furniture-'+id}><i/><i/><i/></span>
}

export function Scene({placements}:{placements:HomeState['placements']}) {
  return <div className="scene" role="img" aria-label="暖木风格的共享客厅">
    <div className="window"><i/><b/><span/></div>
    <div className="baseboard"/>
    <div className="floorboards"/>
    <div className="sofa"><i/><i/><b/></div>
    <div className="shelf"/>
    <div className="side-table"/>
    {Object.entries(placements).map(([slot,id]) => id && <div className={'scene-piece slot-'+slot} key={slot}><Furniture id={id}/></div>)}
  </div>
}
