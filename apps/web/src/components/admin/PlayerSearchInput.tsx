"use client";

import { useTRPC } from "~/trpc/react";
import { EntitySearchInput } from "./EntitySearchInput";
import { useQuery, useMutation } from "@tanstack/react-query";

interface PlayerSearchInputProps {
  value: string;
  onChange: (value: string) => void;
}

export function PlayerSearchInput({ value, onChange }: PlayerSearchInputProps) {
  const api = useTRPC();
  const { data: players } = useQuery(api.player.getAll.queryOptions());
  const createMutation = useMutation(api.player.create.mutationOptions());

  return (
    <EntitySearchInput
      value={value}
      onChange={onChange}
      entityLabel="Player"
      items={players}
      onCreate={async (name) => {
        const result = await createMutation.mutateAsync({ name });
        return { name: result!.name };
      }}
    />
  );
}
