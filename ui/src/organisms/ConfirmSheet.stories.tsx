import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { useState } from "react";
import { Button } from "#ui/atoms/Button";
import { ConfirmSheet } from "#ui/organisms/ConfirmSheet";

const meta = {
  title: "Organisms/ConfirmSheet",
  component: ConfirmSheet,
  args: {
    open: false,
    onOpenChange: () => {},
    onConfirm: () => {},
    title: "¿Eliminar esta comida?",
    description: "No podrás recuperarla.",
    confirmLabel: "Eliminar",
    destructive: true,
  },
} satisfies Meta<typeof ConfirmSheet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: function Render(args) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button fullWidth={false} variant="destructive" onClick={() => setOpen(true)}>Eliminar</Button>
        <ConfirmSheet {...args} open={open} onOpenChange={setOpen} onConfirm={() => setOpen(false)} />
      </>
    );
  },
};

export const Open: Story = {
  ...Default,
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getAllByRole("button")[0]);
    await expect(await within(document.body).findByRole("dialog")).toBeVisible();
  },
};
