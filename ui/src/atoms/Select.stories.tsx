import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { useState } from "react";
import { Select } from "#ui/atoms/Select";

const OPTIONS = [
  { value: "sedentary", label: "Sedentario" },
  { value: "light", label: "Ligero" },
  { value: "moderate", label: "Moderado" },
  { value: "active", label: "Activo", disabled: true },
];

const meta = {
  title: "Atoms/Select",
  component: Select,
  args: { label: "Nivel de actividad", options: OPTIONS, placeholder: "Elige uno" },
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: function Render(args) {
    const [value, setValue] = useState("");
    return <Select {...args} value={value} onValueChange={setValue} />;
  },
};
export const WithError: Story = { args: { error: "Elige un nivel" } };
export const Disabled: Story = { args: { disabled: true } };

export const Open: Story = {
  ...Default,
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole("combobox"));
    await expect(await within(document.body).findByRole("listbox")).toBeVisible();
  },
};
