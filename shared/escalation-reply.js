export function escalationAwaitingReply(entry) {
  const replies = entry.replies?.length ?? 0;
  return replies === 0 || entry.followUp?.afterReplies === replies;
}