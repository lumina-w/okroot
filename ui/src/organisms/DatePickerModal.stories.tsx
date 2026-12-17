import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { useState } from "react";
import { DatePickerModal } from "#ui/organisms/DatePickerModal";

const meta = {
  title: "Organisms/DatePickerModal",
  component: DatePickerModal,
  args: { label: "Fecha de nacimiento", value: "", onChange: () => {}, placeholder: "Elige una fecha" },
} satisfies Meta<typeof DatePickerModal>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <DatePickerModal {...args} value={value} onChange={setValue} />;
  },
};
export const WithError: Story = { args: { error: "Elige una fecha" } };

export const Open: Story = {
  ...Default,
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getAllByRole("button")[0]);
    await expect(await within(document.body).findByRole("dialog")).toBeVisible();
  },
};
