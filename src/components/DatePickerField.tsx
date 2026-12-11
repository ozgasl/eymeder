import { useState } from "react";
import { format, isValid, parse } from "date-fns";
import { tr } from "date-fns/locale";
import { CalendarIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// Tarayıcı diline bağlı <input type="date"> yerine: her zaman gün/ay/yıl
// gösteren, açılır takvimli alan. Değer "YYYY-MM-DD" (date) veya
// "YYYY-MM-DDTHH:mm" (withTime) biçiminde; yani eski input değerleriyle uyumlu.
interface Props {
  id?: string;
  value: string | null | undefined;
  onChange: (value: string) => void;
  withTime?: boolean;
  placeholder?: string;
  required?: boolean;
  clearable?: boolean;
  className?: string;
}

const DATE_FMT = "yyyy-MM-dd";

function parseValue(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const d = parse(value.slice(0, 10), DATE_FMT, new Date());
  if (!isValid(d)) return undefined;
  if (value.length >= 16) {
    d.setHours(Number(value.slice(11, 13)) || 0, Number(value.slice(14, 16)) || 0, 0, 0);
  }
  return d;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function DatePickerField({ id, value, onChange, withTime, placeholder, required, clearable, className }: Props) {
  const [open, setOpen] = useState(false);
  const date = parseValue(value);
  const hh = date ? date.getHours() : 9;
  const mm = date ? date.getMinutes() : 0;

  const emit = (d: Date, h: number, m: number) => {
    const day = format(d, DATE_FMT);
    onChange(withTime ? `${day}T${pad(h)}:${pad(m)}` : day);
  };

  const label = date ? format(date, withTime ? "dd.MM.yyyy HH:mm" : "dd.MM.yyyy", { locale: tr }) : placeholder ?? "Tarih seçin";

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-required={required}
            className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")}
          >
            <CalendarIcon className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" />
            {label}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start" portal={false}>
          <Calendar
            mode="single"
            locale={tr}
            weekStartsOn={1}
            selected={date}
            defaultMonth={date}
            onSelect={(d) => {
              if (!d) return;
              emit(d, hh, mm);
              if (!withTime) setOpen(false);
            }}
            initialFocus
          />
          {withTime && (
            <div className="flex items-center justify-between gap-2 border-t p-3">
              <div className="flex items-center gap-1 text-sm">
                <select
                  aria-label="Saat"
                  className="h-8 rounded-md border bg-background px-1"
                  value={hh}
                  onChange={(e) => emit(date ?? new Date(), Number(e.target.value), mm)}
                >
                  {Array.from({ length: 24 }, (_, i) => (
                    <option key={i} value={i}>{pad(i)}</option>
                  ))}
                </select>
                :
                <select
                  aria-label="Dakika"
                  className="h-8 rounded-md border bg-background px-1"
                  value={mm}
                  onChange={(e) => emit(date ?? new Date(), hh, Number(e.target.value))}
                >
                  {Array.from({ length: 12 }, (_, i) => i * 5).map((m) => (
                    <option key={m} value={m}>{pad(m)}</option>
                  ))}
                </select>
              </div>
              <Button type="button" size="sm" onClick={() => setOpen(false)}>Tamam</Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
      {clearable && date && (
        <Button type="button" variant="ghost" size="icon" aria-label="Tarihi temizle" onClick={() => onChange("")}>
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
