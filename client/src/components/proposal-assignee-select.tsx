import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import type { AssignmentUser } from "@shared/proposalAssignments";

// Kept separate from the board's controls: proposal eligibility is team-specific.
export function ProposalAssigneeSelect({
  users, selected, labels, onChange, onOpen, disabled, testId,
}: {
  users: AssignmentUser[];
  selected: number[];
  labels: Map<number, string>;
  onChange: (ids: number[]) => void;
  onOpen: () => void;
  disabled: boolean;
  testId: string;
}) {
  return (
    <div className="space-y-2">
      <DropdownMenu onOpenChange={open => { if (open) onOpen(); }}>
        <DropdownMenuTrigger asChild>
          <button type="button" disabled={disabled} data-testid={testId}
            aria-label="Choose task assignees"
            className="w-full text-sm border border-input rounded-[2px] bg-background px-3 py-2 text-left text-foreground hover:border-primary/60 focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50 transition-colors">
            {selected.length ? `${selected.length} selected — change assignees` : "Unassigned — choose assignees"}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="max-h-60 overflow-y-auto rounded-[2px] border border-border shadow-none">
          {users.map(user => (
            <DropdownMenuCheckboxItem key={user.id} checked={selected.includes(user.id)}
              data-testid={`proposal-assignee-option-${user.id}`}
              className="rounded-[2px]"
              onSelect={event => event.preventDefault()}
              onCheckedChange={checked => onChange(checked
                ? [...selected, user.id] : selected.filter(id => id !== user.id))}>
              <span>{user.displayName} <span className="font-mono text-[11px] text-muted-foreground">({user.email})</span></span>
            </DropdownMenuCheckboxItem>
          ))}
          {!users.length && <p className="p-2 text-xs font-mono text-muted-foreground">No active team members available.</p>}
        </DropdownMenuContent>
      </DropdownMenu>
      <ul className="flex flex-wrap gap-1.5" aria-label="Selected assignees">
        {selected.map(id => (
          <li key={id} className="inline-flex items-center gap-1.5 rounded-[2px] border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-medium text-brand">
            <span>{labels.get(id) ?? `User #${id}`}</span>
            <button type="button" disabled={disabled} className="text-muted-foreground hover:text-foreground disabled:opacity-50"
              aria-label={`Remove ${labels.get(id) ?? `User #${id}`}`}
              onClick={() => onChange(selected.filter(value => value !== id))}>×</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
