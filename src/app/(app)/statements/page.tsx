"use client";
import * as React from "react";
import { FileText } from "lucide-react";
import { Button, Select } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { Card, PageHeader } from "@/components/shared/bits";
import { StatementTable } from "@/components/views/statement-table";
import { useDb } from "@/lib/store";

export default function StatementsPage() {
  const db = useDb(), [type, setType] = React.useState("");
  return (
    <>
      <PageHeader title="Statements" description="PDF bills and statements for customers and karigars." actions={<><Button onClick={() => openForm("statement", { partyType: "customer" })}><FileText />Customer statement</Button><Button variant="outline" onClick={() => openForm("statement", { partyType: "karigar" })}><FileText />Karigar statement</Button></>} />
      <Card flush><StatementTable rows={db.statements.filter((s) => !type || s.partyType === type)} filters={<Select aria-label="Statement type" value={type} onChange={(e) => setType(e.target.value)} className="w-44"><option value="">All statements</option><option value="customer">Customer</option><option value="karigar">Karigar</option></Select>} /></Card>
    </>
  );
}
