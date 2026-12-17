import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SelectableCard } from "#ui/molecules/SelectableCard";

const meta = {
  title: "Molecules/SelectableCard",
  component: SelectableCard,
  args: { title: "Celiaquía", subtitle: "Sin gluten ni contaminación cruzada", selected: false, onClick: () => {}, role: "checkbox" },
} satisfies Meta<typeof SelectableCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: function Render(args) {
    const [selected, setSelected] = useState(args.selected);
    return <SelectableCard {...args} selected={selected} onClick={() => setSelected((current) => !current)} />;
  },
};
export const Selected: Story = { args: { selected: true } };
