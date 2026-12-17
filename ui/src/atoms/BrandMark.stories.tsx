import type { Meta, StoryObj } from "@storybook/react-vite";
import { BrandMark } from "#ui/atoms/BrandMark";

const meta = { title: "Atoms/BrandMark", component: BrandMark, args: { size: 48 } } satisfies Meta<typeof BrandMark>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Inverse: Story = {
  args: { inverse: true },
  decorators: [(Story) => <div className="inline-block rounded-md bg-action p-3"><Story /></div>],
};
