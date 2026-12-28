import React from 'react';
import {Link} from 'react-router-dom';

export const palette={ink:'#2b2d31',yellow:'#e3ab2f',green:'#3f6b50',red:'#a1361f',slate:'#7b818c',sky:'#8aa9bf'};
export const priorityColors={High:palette.red,Medium:palette.yellow,Low:palette.green};

function ChartHead({title,subtitle}){
  return <header className="chart-head"><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</header>;
}

export function KpiCard({label,value,hint,tone='neutral',to}){
  const body=<>
    <span className="kpi-label">{label}</span>
    <strong className="kpi-value">{value}</strong>
    {hint&&<small className="kpi-hint">{hint}</small>}
  </>;
  const className='kpi-card tone-'+tone;
  return to?<Link className={className} to={to}>{body}</Link>:<article className={className}>{body}</article>;
}

export function DonutChart({title,subtitle,segments,centerValue,centerLabel,emptyText='No data yet'}){
  const total=segments.reduce((sum,segment)=>sum+segment.value,0);
  const radius=44;
  const circumference=2*Math.PI*radius;
  let consumed=0;
  return <section className="chart-card">
    <ChartHead title={title} subtitle={subtitle}/>
    {total===0?<p className="chart-empty">{emptyText}</p>:<div className="donut-wrap">
      <svg className="donut" viewBox="0 0 120 120" role="img"
        aria-label={title+': '+segments.map(segment=>segment.label+' '+segment.value).join(', ')}>
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#eceef0" strokeWidth="14"/>
        {segments.filter(segment=>segment.value>0).map(segment=>{
          const length=(segment.value/total)*circumference;
          const arc=<circle key={segment.label} cx="60" cy="60" r={radius} fill="none" stroke={segment.color}
            strokeWidth="14" strokeDasharray={`${length} ${circumference-length}`} strokeDashoffset={-consumed}
            transform="rotate(-90 60 60)"/>;
          consumed+=length;
          return arc;
        })}
        <text x="60" y="58" textAnchor="middle" className="donut-value">{centerValue}</text>
        <text x="60" y="74" textAnchor="middle" className="donut-label">{centerLabel}</text>
      </svg>
      <ul className="legend">
        {segments.map(segment=><li key={segment.label}><i style={{background:segment.color}}/><span>{segment.label}</span><strong>{segment.value}</strong></li>)}
      </ul>
    </div>}
  </section>;
}

export function BarChart({title,subtitle,items,emptyText='No data yet'}){
  const max=Math.max(1,...items.map(item=>item.value));
  const total=items.reduce((sum,item)=>sum+item.value,0);
  return <section className="chart-card">
    <ChartHead title={title} subtitle={subtitle}/>
    {total===0?<p className="chart-empty">{emptyText}</p>:<ul className="bar-list">
      {items.map(item=><li key={item.label}>
        <div className="bar-meta"><span>{item.label}</span><strong>{item.value}</strong></div>
        <div className="bar-track"><span style={{width:(item.value/max*100)+'%',background:item.color}}/></div>
      </li>)}
    </ul>}
  </section>;
}

export function StackedBars({title,subtitle,rows,legend,emptyText='No data yet'}){
  const totals=rows.map(row=>row.segments.reduce((sum,segment)=>sum+segment.value,0));
  const max=Math.max(1,...totals);
  const hasData=totals.some(total=>total>0);
  return <section className="chart-card chart-wide">
    <ChartHead title={title} subtitle={subtitle}/>
    {!hasData?<p className="chart-empty">{emptyText}</p>:<>
      <div className="stack-legend">
        {legend.map(item=><span key={item.label}><i style={{background:item.color}}/>{item.label}</span>)}
      </div>
      <ul className="stack-list">
        {rows.map((row,index)=><li key={row.label} className="stack-row">
          <div className="bar-meta"><span>{row.label}</span><strong>{totals[index]}</strong></div>
          <div className="stack-track">
            {row.segments.filter(segment=>segment.value>0).map(segment=><span key={segment.label}
              title={segment.label+': '+segment.value}
              style={{width:(segment.value/max*100)+'%',background:segment.color}}/>)}
          </div>
        </li>)}
      </ul>
    </>}
  </section>;
}