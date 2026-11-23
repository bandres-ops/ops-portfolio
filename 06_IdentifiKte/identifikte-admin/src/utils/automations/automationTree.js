export const makePredicate = () => ({
  type: 'predicate',
  field: 'event.id',
  operator: 'EQ',
  value: '',
});
export const makeGroup = () => ({ type: 'group', operator: 'AND', children: [] });
export const normalizeTree = (tree, conditions = []) =>
  tree || {
    type: 'group',
    operator: 'AND',
    children: conditions.map((item) => ({ type: 'predicate', ...item })),
  };
export const MAX_CONDITION_DEPTH = 5;
export const canAddConditionGroup = (depth, maxDepth = MAX_CONDITION_DEPTH) => depth < maxDepth;
export const replaceConditionChild = (node, index, child) => ({
  ...node,
  children: node.children.map((item, i) => (i === index ? child : item)),
});
export const removeConditionChild = (node, index) => ({
  ...node,
  children: node.children.filter((_, i) => i !== index),
});
export const appendConditionChild = (node, child) => ({ ...node, children: [...node.children, child] });
