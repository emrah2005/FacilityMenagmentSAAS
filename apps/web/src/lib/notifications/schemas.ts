import { z } from "zod";

export const topics = [
  "assignment",
  "due_date",
  "priority",
  "message",
  "cancelled",
  "updated",
] as const;

const chosenTopics = z.array(z.enum(topics));

// A channel that is not connected is not sent, and its stored choice stays.
export const preferencesSchema = z.object({
  inApp: chosenTopics,
  email: chosenTopics.optional(),
  push: chosenTopics.optional(),
});
