import { useState } from "react";
import { ChevronsUpDown, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { normalizePlace } from "@/lib/placeNormalize";
import type { CommitteePerson } from "@/services/committeeService";

// Platformdaki üyelerden birini seçtirir (karar: sorumlu/üye her zaman kayıtlı
// biri). "ozgur" yazınca "Özgür" bulunur: cmdk'nın kendi filtresi Türkçe
// harfleri katlamıyor, normalizePlace aynı katlamayı isimlere de uygular.
interface MemberPickerProps {
  people: CommitteePerson[];
  excludeIds?: ReadonlySet<string>;
  onPick: (person: CommitteePerson) => void;
  label: string;
  disabled?: boolean;
}

export const initials = (name: string | null | undefined) =>
  (name ?? "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr"))
    .join("");

export function MemberPicker({ people, excludeIds, onPick, label, disabled }: MemberPickerProps) {
  const [open, setOpen] = useState(false);
  const options = excludeIds ? people.filter((p) => !excludeIds.has(p.id)) : people;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" disabled={disabled} className="justify-between gap-2">
          <span className="flex items-center gap-2">
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {label}
          </span>
          <ChevronsUpDown className="h-4 w-4 opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="start">
        <Command
          filter={(value, search) => (normalizePlace(value).includes(normalizePlace(search)) ? 1 : 0)}
        >
          <CommandInput placeholder="İsimle ara…" />
          <CommandList>
            <CommandEmpty>Platformda bu isimle kayıtlı üye yok.</CommandEmpty>
            <CommandGroup>
              {options.map((person) => (
                <CommandItem
                  key={person.id}
                  // cmdk value'yu filtrelemede kullanır; aynı isimli iki kişi
                  // karışmasın diye id ekleniyor (filtre yine isimde eşleşir).
                  value={`${person.full_name ?? ""} ${person.id}`}
                  onSelect={() => {
                    onPick(person);
                    setOpen(false);
                  }}
                >
                  <Avatar className="mr-2 h-6 w-6">
                    <AvatarImage src={person.avatar_url ?? undefined} alt="" />
                    <AvatarFallback className="text-[10px]">{initials(person.full_name)}</AvatarFallback>
                  </Avatar>
                  {person.full_name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
