import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { useState } from "react";
import { Button } from "#ui/atoms/Button";
import { Sheet } from "#ui/organisms/Sheet";

const meta = {
  title: "Organisms/Sheet",
  component: Sheet,
  args: { open: false, onOpenChange: () => {}, title: "Agregar comida", description: "Elige el momento del día", children: null },
} satisfies Meta<typeof Sheet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: function Render(args) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button fullWidth={false} onClick={() => setOpen(true)}>Abrir</Button>
        <Sheet {...args} open={open} onOpenChange={setOpen}>
          <p>Desayuno, almuerzo, cena o snack.</p>
        </Sheet>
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
