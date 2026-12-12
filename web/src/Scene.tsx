import type {HomeState} from './api'

function Furniture({id}:{id:string}) {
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
