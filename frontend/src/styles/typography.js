export const FDC_FONT_FAMILY = {
  ui: "'Chakra Petch', 'Noto Sans Thai', Tahoma, Arial, sans-serif",
  heading: "'Chakra Petch', 'Noto Sans Thai', Tahoma, Arial, sans-serif",
  numeric: "'Chakra Petch', 'Noto Sans Thai', Tahoma, Arial, sans-serif",
};

const CHART_LABEL_BUMP_PX = 2;

export const FDC_CANVAS_FONT = {
  ui(size, weight = 500) {
    return `${weight} ${Number(size) + CHART_LABEL_BUMP_PX}px ${FDC_FONT_FAMILY.ui}`;
  },
  heading(size, weight = 700) {
    return `${weight} ${Number(size) + CHART_LABEL_BUMP_PX}px ${FDC_FONT_FAMILY.heading}`;
  },
  numeric(size, weight = 600) {
    return `${weight} ${Number(size) + CHART_LABEL_BUMP_PX}px ${FDC_FONT_FAMILY.numeric}`;
  },
};

export const FDC_SVG_FONT_FAMILY = 'var(--font-family-numeric)';
