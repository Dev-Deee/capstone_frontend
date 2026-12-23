"use client";

import { useState } from "react";
import {
  AppShell, Badge, Banner, Button, Card, Checkbox, DataTable, Dialog, Dropdown, EmptyState, Field, HeadCell,
  Input, PageHeader, Radio, RadioGroup, Row, Cell, Select, Skeleton, SkeletonRows, SwitcherButton, Tabs,
  Textarea, THead, ToastProvider, useToast, cx,
} from "@/components/ds";

const swatches: Array<[string, string, string]> = [
  ["canvas", "bg-canvas", "Page background"], ["panel", "bg-panel", "Cards, inputs, menus"],
  ["line", "bg-line", "Dividers (decorative)"], ["edge", "bg-edge", "Control edges, 3:1"],
  ["fg", "bg-fg", "Text"], ["fg-muted", "bg-fg-muted", "Secondary text"], ["fg-subtle", "bg-fg-subtle", "Hints, metadata"],
  ["accent", "bg-accent", "Primary action, focus, links"], ["accent-hover", "bg-accent-hover", "Primary hover"],
  ["accent-tint", "bg-accent-tint", "Active nav, selected rows"],
  ["success", "bg-success", "Status text"], ["warning", "bg-warning", "Status text"], ["danger", "bg-danger", "Status text, destructive"],
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4 border-t border-line pt-8">
      <h2 id={id} className="text-xl font-semibold text-fg">{title}</h2>
      {children}
    </section>
  );
}

function State({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-fg-subtle">{label}</p>
      {children}
    </div>
  );
}

function ToastDemo() {
  const toast = useToast();
  return <Button variant="secondary" onClick={() => toast("Invite sent")}>Show a toast</Button>;
}

export default function Gallery() {
  const [dark, setDark] = useState(false);
  const [tab, setTab] = useState<"users" | "invites" | "roles">("users");
  const [dialog, setDialog] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [selected, setSelected] = useState("p1");

  return (
    <ToastProvider>
      <div className={cx(dark && "dark")}>
        <div className="min-h-screen bg-canvas px-4 py-8 text-fg sm:px-8">
          <div className="mx-auto max-w-5xl space-y-10">
            <PageHeader title="Design system" description="Direction B, Calm blue. Every component and state. Use Tab to see focus rings."
              actions={<Button variant="secondary" size="compact" onClick={() => setDark((d) => !d)}>{dark ? "Show light" : "Show dark (token check only)"}</Button>} />

            <Section id="colour" title="Colour">
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {swatches.map(([name, cls, use]) => (
                  <li key={name} className="flex items-center gap-3 rounded-card border border-line bg-panel p-3">
                    <span className={cx("h-10 w-10 shrink-0 rounded-control border border-line", cls)} aria-hidden="true" />
                    <span><span className="block text-sm font-medium">{name}</span><span className="block text-xs text-fg-subtle">{use}</span></span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section id="type" title="Type and spacing">
              <div className="space-y-2 rounded-card border border-line bg-panel p-5">
                <p className="text-display font-semibold">Display 32/40</p>
                <p className="text-2xl font-semibold">Page title 24/32</p>
                <p className="text-xl font-semibold">Section 20/28</p>
                <p className="text-base">Large body 16/24</p>
                <p className="text-sm">Body 14/20. Geist, weights 400, 500 and 600 only.</p>
                <p className="text-xs text-fg-subtle">Small 12/16, for hints and metadata</p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                  <div key={n} className="text-center">
                    <div className="bg-accent-tint" style={{ width: n * 4, height: n * 4 }} />
                    <p className="mt-1 text-xs text-fg-subtle">{n * 4}</p>
                  </div>
                ))}
              </div>
            </Section>

            <Section id="buttons" title="Buttons">
              <div className="grid gap-6 sm:grid-cols-2">
                {(["primary", "secondary", "quiet", "destructive"] as const).map((v) => (
                  <State key={v} label={v}>
                    <div className="flex flex-wrap gap-2">
                      <Button variant={v}>{v === "destructive" ? "Delete" : "Save changes"}</Button>
                      <Button variant={v} disabled>Disabled</Button>
                      <Button variant={v} loading>Saving…</Button>
                      <Button variant={v} size="compact">Compact</Button>
                    </div>
                  </State>
                ))}
              </div>
            </Section>

            <Section id="forms" title="Form fields">
              <div className="grid gap-6 sm:grid-cols-2">
                <Field label="Email" required hint="We'll send the invite here."><Input type="email" placeholder="name@school.edu" /></Field>
                <Field label="Email" required error="Enter an email address, like name@school.edu."><Input type="email" defaultValue="ada@" /></Field>
                <Field label="Phone number"><Input type="tel" disabled defaultValue="+234 801 234 5678" /></Field>
                <Field label="Cohort" required>
                  <Select defaultValue=""><option value="" disabled>Choose a cohort</option><option>Alpha</option><option>Beta</option></Select>
                </Field>
                <Field label="Reason" required hint="Students see this." className="sm:col-span-2"><Textarea placeholder="Arrived after the code changed" /></Field>
                <div>
                  <Checkbox label="Send the invite by email" defaultChecked />
                  <Checkbox label="Disabled option" disabled />
                  <Checkbox label="I consent to Cadence collecting and processing my data" hint="Required to create an account." />
                </div>
                <RadioGroup legend="Role">
                  <Radio name="role" label="Facilitator" defaultChecked />
                  <Radio name="role" label="Admin" hint="Can manage people in their cohorts." />
                  <Radio name="role" label="Unavailable" disabled />
                </RadioGroup>
              </div>
            </Section>

            <Section id="status" title="Badges and banners">
              <div className="flex flex-wrap gap-2">
                <Badge tone="success">Present</Badge><Badge tone="warning">Late</Badge><Badge tone="danger">Absent</Badge>
                <Badge tone="accent">New</Badge><Badge>Inactive</Badge>
              </div>
              <div className="space-y-3">
                <Banner title="Phone verification is off">Codes can't be sent until an SMS provider is set up.</Banner>
                <Banner tone="success" title="Invites sent">3 sent, 1 skipped.</Banner>
                <Banner tone="warning" title="This session ends in 5 minutes">Students who haven't checked in will be marked absent.</Banner>
                <Banner tone="danger" title="Couldn't load the roster" action={<Button variant="secondary" size="compact">Try again</Button>}>
                  Check your connection, then try again.
                </Banner>
              </div>
            </Section>

            <Section id="cards" title="Cards, tabs and page header">
              <Card title="People" description="Everyone in Feature School." actions={<Button size="compact">Invite people</Button>}>
                <Tabs label="People" value={tab} onChange={setTab}
                  tabs={[{ id: "users", label: "Users" }, { id: "invites", label: "Student invites" }, { id: "roles", label: "Roles" }]}>
                  <p className="text-sm text-fg-muted">Panel for “{tab}”. Use the arrow keys to move between tabs.</p>
                </Tabs>
              </Card>
            </Section>

            <Section id="table" title="Table">
              <DataTable caption="People" maxHeight="18rem">
                <THead>
                  <tr><HeadCell>Name</HeadCell><HeadCell hideOnPhone>Email</HeadCell><HeadCell>Status</HeadCell><HeadCell align="right"><span className="sr-only">Actions</span></HeadCell></tr>
                </THead>
                <tbody>
                  {[["p1", "Ada Obi", "ada@school.edu", "success", "Active"], ["p2", "Bayo Kalu", "bayo@school.edu", "warning", "Invited"],
                    ["p3", "Chidi Eze", "chidi@school.edu", "neutral", "Inactive"], ["p4", "Dami Ade", "dami@school.edu", "success", "Active"],
                    ["p5", "Efe Uche", "efe@school.edu", "success", "Active"], ["p6", "Funmi Ola", "funmi@school.edu", "danger", "Suspended"]].map(([id, n, e, tone, s]) => (
                    <Row key={id} selected={selected === id} onOpen={() => setSelected(id)} label={`Open ${n}`}>
                      <Cell><span className="font-medium">{n}</span></Cell>
                      <Cell hideOnPhone className="text-fg-muted">{e}</Cell>
                      <Cell><Badge tone={tone as "success"}>{s}</Badge></Cell>
                      <Cell align="right">
                        <span onClick={(ev) => ev.stopPropagation()}>
                          <Dropdown label={`Actions for ${n}`} items={[
                            { label: "Edit", onSelect: () => setPicked(`Edit ${n}`) },
                            { label: "Deactivate", onSelect: () => setPicked(`Deactivate ${n}`), destructive: true },
                          ]} />
                        </span>
                      </Cell>
                    </Row>
                  ))}
                </tbody>
              </DataTable>
              {picked && <p className="text-sm text-fg-muted" role="status">Picked: {picked}</p>}
            </Section>

            <Section id="overlays" title="Dialog and toast">
              <div className="flex flex-wrap gap-2">
                <Button variant="destructive" onClick={() => setDialog(true)}>Withdraw consent</Button>
                <ToastDemo />
              </div>
              <Dialog open={dialog} onClose={() => setDialog(false)} title="Withdraw your consent?"
                description="You'll be signed out on every device, and you'll need to agree again before using Cadence."
                footer={<><Button variant="quiet" onClick={() => setDialog(false)}>Cancel</Button><Button variant="destructive" onClick={() => setDialog(false)}>Yes, withdraw</Button></>} />
            </Section>

            <Section id="states" title="Empty, loading and error">
              <div className="grid gap-4 sm:grid-cols-3">
                <Card><EmptyState title="No students yet" action={<Button size="compact">Share an invite code</Button>}>Students appear here once they join with a code.</EmptyState></Card>
                <Card><div aria-busy="true"><span className="sr-only">Loading…</span><SkeletonRows rows={3} /><Skeleton className="mt-4 h-9 w-28" /></div></Card>
                <Card><Banner tone="danger" title="Couldn't load the roster">Check your connection, then try again.</Banner></Card>
              </div>
            </Section>

            <Section id="shell" title="App shell">
              <p className="text-sm text-fg-muted">Below 768 px the sidebar becomes the &quot;Open menu&quot; drawer. Resize to see it.</p>
              <div className="h-[28rem] overflow-hidden rounded-card border border-line [transform:translateZ(0)]">
                <AppShell brand={<span className="text-sm font-semibold">Cadence</span>}
                  switcher={<SwitcherButton label="Institution" name="Feature School of Technology" />}
                  nav={[{ href: "/design", label: "Home" }, { href: "/design/people", label: "People" }, { href: "/design/messages", label: "Messages", badge: 2, badgeLabel: "2 unread" }]}
                  current="/design"
                  account={<div className="text-sm"><p className="font-medium">Folake Ade</p><p className="text-xs text-fg-subtle">Super admin</p></div>}>
                  <PageHeader title="Good afternoon, Folake" description="Here's today in Feature School." />
                  <Card title="Today"><p className="text-sm text-fg-muted">3 sessions, 82% attendance so far.</p></Card>
                </AppShell>
              </div>
            </Section>
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}
