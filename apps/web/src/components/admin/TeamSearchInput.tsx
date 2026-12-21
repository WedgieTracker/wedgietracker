"use client";

import { useTRPC } from "~/trpc/react";
import { EntitySearchInput } from "./EntitySearchInput";
import { useQuery, useMutation } from "@tanstack/react-query";

interface TeamSearchInputProps {
  value: string;
  onChange: (value: string) => void;
}

export function TeamSearchInput({ value, onChange }: TeamSearchInputProps) {
  const api = useTRPC();
  const { data: teams } = useQuery(api.team.getAll.queryOptions());
  const createMutation = useMutation(api.team.create.mutationOptions());

  return (
    <EntitySearchInput
      value={value}
      onChange={onChange}
      entityLabel="Team"
      items={teams}
      onCreate={async (name) => {
        const result = await createMutation.mutateAsync({ name });
        return { name: result!.name };
      }}
    />
  );
}
