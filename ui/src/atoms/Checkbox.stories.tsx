import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Checkbox } from "#ui/atoms/Checkbox";

const meta = { title: "Atoms/Checkbox", component: Checkbox, args: { "aria-label": "Acepto los términos" } } satisfies Meta<typeof Checkbox>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: function Render(args) {
    const [checked, setChecked] = useState(false);
    return (
      <label className="flex items-center gap-2">
        <Checkbox {...args} checked={checked} onChange={(event) => setChecked(event.target.checked)} />
        Acepto los términos
      </label>
    );
  },
};
export const Checked: Story = { args: { checked: true, readOnly: true } };
export const Disabled: Story = { args: { disabled: true } };
