export const sizes = ['XS', 'S', 'M', 'L', 'XL'];
export const stock = { XS: 0, S: 3, M: 0, L: 1, XL: 2 };
export const original = 'M';
export const stages = ['ordered', 'reserved', 'received', 'shipped'];

export function newOrder() {
  return { stage: 0, size: null, reason: null, stock: { ...stock } };
}

export function change(order, action) {
  if (
    order.stage === 0 &&
    action.kind === 'exchange' &&
    sizes.includes(action.size) &&
    action.size !== original &&
    order.stock[action.size] > 0 &&
    ['small', 'large', 'fit'].includes(action.reason)
  ) {
    const { size, reason } = action;
    return { stage: 1, size, reason, stock: { ...order.stock, [size]: order.stock[size] - 1 } };
  }
  if (order.stage === 1 && action.kind === 'receive') {
    return { ...order, stage: 2, stock: { ...order.stock, [original]: order.stock[original] + 1 } };
  }
  if (order.stage === 2 && action.kind === 'ship') return { ...order, stage: 3 };
  return null;
}
