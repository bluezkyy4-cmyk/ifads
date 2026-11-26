export const ENTITY_GRAPH_TYPES = ['UNIT', 'FP', 'TGT', 'OBSERVER'];

export const ENTITY_GRAPH_LAYOUT = Object.freeze({
  nodeWidth: 220,
  nodeHeight: 56,
  minimumColumnGap: 72,
  rowGap: 10,
  activeMinimumGap: 4,
  marginX: 26,
  headerHeight: 52,
  marginBottom: 28,
  minimumHeight: 500,
  viewportInset: 12,
});

export const ENTITY_GRAPH_ZOOM = Object.freeze({
  minimum: 0.5,
  maximum: 1.6,
  step: 0.1,
});

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function clampEntityGraphZoom(value) {
  const zoom = finite(value, 1);
  return Number(clamp(zoom, ENTITY_GRAPH_ZOOM.minimum, ENTITY_GRAPH_ZOOM.maximum).toFixed(2));
}

export function calculateEntityGraphFitZoom({ width, height, viewportWidth, viewportHeight } = {}) {
  const graphWidth = Math.max(1, finite(width, 1));
  const graphHeight = Math.max(1, finite(height, 1));
  const availableWidth = Math.max(1, finite(viewportWidth, 1));
  const availableHeight = Math.max(1, finite(viewportHeight, 1));
  return clampEntityGraphZoom(Math.min(1, availableWidth / graphWidth, availableHeight / graphHeight));
}

export function buildEntityGraphLayout(nodes = [], viewportWidth = 0, options = {}) {
  const config = { ...ENTITY_GRAPH_LAYOUT, ...options };
  const types = options.types || ENTITY_GRAPH_TYPES;
  const minimumWidth = (config.marginX * 2)
    + (config.nodeWidth * types.length)
    + (config.minimumColumnGap * Math.max(0, types.length - 1));
  const width = Math.max(minimumWidth, Math.floor(finite(viewportWidth)));
  const columnGap = types.length > 1
    ? Math.max(
      config.minimumColumnGap,
      (width - (config.marginX * 2) - (config.nodeWidth * types.length)) / (types.length - 1),
    )
    : 0;
  const columns = Object.fromEntries(types.map((type) => [
    type,
    nodes.filter((node) => node.type === type),
  ]));
  const maxRows = Math.max(1, ...types.map((type) => columns[type].length));
  const height = Math.max(
    config.minimumHeight,
    config.headerHeight
      + (maxRows * config.nodeHeight)
      + (Math.max(0, maxRows - 1) * config.rowGap)
      + config.marginBottom,
  );
  const positions = new Map();
  types.forEach((type, columnIndex) => {
    const columnNodes = columns[type];
    const occupiedHeight = (columnNodes.length * config.nodeHeight)
      + (Math.max(0, columnNodes.length - 1) * config.rowGap);
    const availableHeight = height - config.headerHeight - config.marginBottom;
    const offset = Math.max(0, Math.min(36, (availableHeight - occupiedHeight) / 2));
    columnNodes.forEach((node, rowIndex) => {
      positions.set(node.id, {
        x: config.marginX + (columnIndex * (config.nodeWidth + columnGap)),
        y: config.headerHeight + offset + (rowIndex * (config.nodeHeight + config.rowGap)),
      });
    });
  });
  return { width, height, columnGap, columns, positions, config, types };
}

export function followEntityGraphActivePath({
  nodes = [],
  positions = new Map(),
  activePathIds = new Set(),
  activeId = '',
  scrollTop = 0,
  viewportHeight = 0,
  zoom = 1,
  canvasHeight = 0,
  config: options = {},
} = {}) {
  const config = { ...ENTITY_GRAPH_LAYOUT, ...options };
  const nextPositions = new Map([...positions].map(([id, position]) => [id, { ...position }]));
  if (!activeId || !activePathIds?.size || finite(viewportHeight) <= 0) return nextPositions;

  const scale = clampEntityGraphZoom(zoom);
  const visibleTop = Math.max(
    config.headerHeight,
    (finite(scrollTop) + config.viewportInset) / scale,
  );
  const visibleBottom = Math.min(
    Math.max(config.headerHeight + config.nodeHeight, finite(canvasHeight, config.minimumHeight) - config.marginBottom),
    (finite(scrollTop) + finite(viewportHeight) - config.viewportInset) / scale,
  );
  const availableHeight = visibleBottom - visibleTop;
  if (availableHeight < config.nodeHeight) return nextPositions;

  const activeBasePosition = positions.get(activeId);
  const anchorCenter = clamp(
    finite(activeBasePosition?.y, visibleTop) + (config.nodeHeight / 2),
    visibleTop + (config.nodeHeight / 2),
    visibleBottom - (config.nodeHeight / 2),
  );
  const groups = new Map();
  nodes.forEach((node) => {
    if (!activePathIds.has(node.id) || !positions.has(node.id)) return;
    if (!groups.has(node.type)) groups.set(node.type, []);
    groups.get(node.type).push(node);
  });

  groups.forEach((groupNodes) => {
    const ordered = [...groupNodes].sort((left, right) => (
      positions.get(left.id).y - positions.get(right.id).y
    ));
    const baseTop = positions.get(ordered[0].id).y;
    const baseBottom = positions.get(ordered[ordered.length - 1].id).y + config.nodeHeight;
    if (baseTop >= visibleTop && baseBottom <= visibleBottom) return;

    const maximumGap = ordered.length > 1
      ? (availableHeight - (ordered.length * config.nodeHeight)) / (ordered.length - 1)
      : config.rowGap;
    const compactGap = ordered.length > 1
      ? Math.max(0, Math.min(config.rowGap, Math.max(config.activeMinimumGap, maximumGap)))
      : 0;
    const step = config.nodeHeight + compactGap;
    const groupHeight = (ordered.length * config.nodeHeight) + (Math.max(0, ordered.length - 1) * compactGap);
    const anchorIndex = ordered.findIndex((node) => node.id === activeId);
    let groupTop = anchorIndex >= 0
      ? anchorCenter - (anchorIndex * step) - (config.nodeHeight / 2)
      : anchorCenter - (groupHeight / 2);

    const activeNodeIsVisible = anchorIndex >= 0
      && activeBasePosition.y >= visibleTop
      && activeBasePosition.y + config.nodeHeight <= visibleBottom;
    if (activeNodeIsVisible) {
      // A hovered/focused node must remain under the pointer while its connected
      // siblings follow the viewport around it.
      groupTop = activeBasePosition.y - (anchorIndex * step);
    } else if (groupHeight <= availableHeight) {
      groupTop = clamp(groupTop, visibleTop, visibleBottom - groupHeight);
    } else {
      const minimumTop = visibleBottom - groupHeight;
      const maximumTop = visibleTop;
      groupTop = clamp(groupTop, minimumTop, maximumTop);
    }

    ordered.forEach((node, index) => {
      const base = positions.get(node.id);
      nextPositions.set(node.id, { ...base, y: groupTop + (index * step) });
    });
  });

  return nextPositions;
}
