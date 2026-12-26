"use client";

import { House as HouseIcon } from "lucide-react";
import { houseName } from "@/lib/house";
import { useRefresh } from "../form";
import { HouseTabs } from "../house-tabs";
import { DeletedHouse } from "../restore-house";

/** The Expenses tab of a deleted house: nothing to change, and the way back. */
export function DeletedExpenses({ house, address }: { house: string; address: string }) {
  return (
    <>
      <div className="house-bar">
        <HouseIcon aria-hidden size={18} />
        <strong>{houseName(address)}</strong>
        <span className="house-bar-state">Deleted</span>
        <HouseTabs house={house} current="expenses" />
      </div>
      <div className="shell">
        <div className="page-body">
          <h1>Expenses</h1>
          <DeletedHouse house={house} onDone={useRefresh()} />
        </div>
      </div>
    </>
  );
}
