import type { Meta, StoryObj } from "@storybook/react-vite";
import { BarChart, type BarChartItem } from "#ui/organisms/BarChart";

const DAYS = ["L", "M", "X", "J", "V", "S", "D"];
const VALUES = [70, 85, 60, 100, 45, 90, 30];
const ITEMS: BarChartItem[] = DAYS.map((label, index) => ({
  id: label,
  label,
  heightPct: VALUES[index],
  ariaLabel: `${label}: ${VALUES[index]} % de la meta`,
  barClassName: "bg-action",
}));

const meta = {
  title: "Organisms/BarChart",
  component: BarChart,
  args: { items: ITEMS, ariaLabel: "Calorías de la semana", dashedLinePct: 80 },
} satisfies Meta<typeof BarChart>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const AsList: Story = { args: { role: "list" } };
