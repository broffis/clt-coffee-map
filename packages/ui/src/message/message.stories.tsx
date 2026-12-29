import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { Message } from "./message.component";

const meta = {
  component: Message,
  args: { children: "Loading shops…" },
} satisfies Meta<typeof Message>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = {};
export const ErrorTone: Story = {
  args: { tone: "error", role: "alert", children: "The draft was not saved." },
};
export const Success: Story = {
  args: { tone: "success", role: "status", children: "Draft saved." },
};
