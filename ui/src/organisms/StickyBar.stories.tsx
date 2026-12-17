import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "#ui/atoms/Button";
import { StickyBar } from "#ui/organisms/StickyBar";

const meta = {
  title: "Organisms/StickyBar",
  component: StickyBar,
  args: { left: <span>3 ingredientes</span>, right: <Button fullWidth={false}>Guardar</Button> },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof StickyBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
