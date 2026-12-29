"use client";
export const PrintButton = ({ label = "Print or save as PDF" }: { label?: string }) => <button type="button" className="btn no-print" onClick={() => window.print()}>{label}</button>;
