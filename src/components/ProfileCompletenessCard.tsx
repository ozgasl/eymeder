import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { profileCompleteness, type MemberLike } from "@/lib/memberStats";
import { missingCompletenessLabels } from "@/lib/onboarding";
import { CheckCircle2, Sparkles } from "lucide-react";

interface ProfileCompletenessCardProps {
  profile: MemberLike;
  onOpenWizard: () => void;
}

export function ProfileCompletenessCard({
  profile,
  onOpenWizard,
}: ProfileCompletenessCardProps) {
  const score = profileCompleteness(profile);
  const missing = missingCompletenessLabels(profile);

  return (
    <Card className="max-w-3xl mx-auto mb-6 border-primary/20">
      <CardContent className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {score === 100 ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
            )}
            <div>
              <p className="font-semibold text-sm">Profil Doluluğu: %{score}</p>
              <p className="text-xs text-muted-foreground">
                {score === 100
                  ? "Harika! Profiliniz eksiksiz görünüyor."
                  : "Eksik bilgilerinizi tamamlayarak mezun ağında daha kolay bulunun."}
              </p>
            </div>
          </div>

          {score < 100 && (
            <Button type="button" size="sm" variant="outline" onClick={onOpenWizard} className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Adım Adım Tamamla
            </Button>
          )}
        </div>

        <div
          className="h-2 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={score}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Profil doluluk oranı"
        >
          <div
            className={
              "h-full transition-all " +
              (score === 100 ? "bg-emerald-600" : "bg-primary")
            }
            style={{ width: `${score}%` }}
          />
        </div>

        {missing.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-xs text-muted-foreground mr-1">Eksik:</span>
            {missing.map((label) => (
              <Badge key={label} variant="secondary" className="text-xs font-normal">
                {label}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
