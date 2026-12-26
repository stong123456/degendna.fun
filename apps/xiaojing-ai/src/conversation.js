// An in-memory scope is renewed on provider changes. Restored and local turns
// never receive one. A break in the conversation also ends online context.
export function modelMessages(messages, scope, text) {
  const history = [];
  for (let i = messages.length - 1; i > 0 && history.length < 10; i -= 2) {
    const user = messages[i-1], assistant = messages[i];
    if (!scope || user.role !== 'user' || assistant.role !== 'assistant' ||
        user.sensitive || assistant.sensitive ||
        user.scope !== scope || assistant.scope !== scope) break;
    history.unshift({role:'user',content:user.content},{role:'assistant',content:assistant.content});
  }
  return [...history,{role:'user',content:text}];
}

// Save the answer the reader clicked with its own question, even during a later turn.
export function reviewPair(messages, assistantId) {
  const index = messages.findIndex(m=>m.id===assistantId);
  const user = messages[index-1], assistant = messages[index];
  if (user?.role !== 'user' || assistant?.role !== 'assistant' || user.sensitive || assistant.sensitive) return null;
  return {user:user.content,assistant:assistant.content};
}
