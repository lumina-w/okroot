import type { Meta, StoryObj } from "@storybook/react-vite";
import { Skeleton, SkeletonCard, SkeletonText } from "#ui/atoms/Skeleton";

const meta = { title: "Atoms/Skeleton", component: Skeleton, args: { className: "h-4 w-32 rounded-sm" } } satisfies Meta<typeof Skeleton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Block: Story = {};
export const Text: Story = { render: () => <SkeletonText lines={3} /> };
export const Card: Story = { render: () => <SkeletonCard /> };
