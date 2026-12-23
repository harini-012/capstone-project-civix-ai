import React from 'react';
import {date} from './api';

export default function ClarificationHistory({items}){
  if(!items.length)return null;
  return <ol className="clarification-history">
    {items.map(item=><li key={item.id}>
      <strong>Officer question</strong><small>{date(item.askedAt)}</small>
      <p className="preserve">{item.question}</p>
      {item.status==='Replied'?<>
        <strong>Citizen reply</strong><small>{date(item.repliedAt)}</small>
        <p className="preserve">{item.reply}</p>
      </>:<small>Waiting for the citizen’s reply</small>}
    </li>)}
  </ol>;
}