import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { fn } from "storybook/test";
import { Button } from "./button.component";

const meta = {
  component: Button,
  args: {
    children: "Open editor",
    onClick: fn(),
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = {
  args: { disabled: true },
};
export const Submit: Story = {
  args: { children: "Save", type: "submit" },
};
