// Only loaded in the test server child process. No explorer or RPC traffic.
globalThis.fetch = async input => {
  const {pathname, searchParams: params} = new URL(input);
  const action = params.get('action');
  if (action === 'balance') return Response.json({result: '0'});
  if (action === 'txlist') return Response.json({result: []});
  if (action === 'tokentx') return Response.json({result: [{tokenSymbol:'USDC', tokenDecimal:'6', value:'100'}]});
  if (pathname.endsWith('/counters')) return Response.json({transactions_count: 3, token_transfers_count: 99});
  if (pathname.endsWith('/transactions')) return Response.json({items: []});
  if (pathname.endsWith('/token-transfers') && params.get('type') === 'ERC-20') {
    return Response.json({items: [{token:{symbol:'USDC', type:'ERC-20'}}]});
  }
  if (pathname.endsWith('/tokens') && params.get('type') === 'ERC-20') return Response.json({items: []});
  if (/\/addresses\/0x[0-9a-f]{40}$/i.test(pathname)) return Response.json({coin_balance:'0'});
  throw Error('Unexpected explorer query');
};
