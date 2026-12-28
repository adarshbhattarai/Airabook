import React from "react"
import { cn } from "@/lib/utils"

export const inputClassName =
  "flex h-control w-full rounded-control border border-input bg-background px-2.5 py-1 text-control ring-offset-background " +
  "file:border-0 file:bg-transparent file:text-control file:font-medium " +
  "placeholder:text-muted-foreground focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

export const Input = React.forwardRef(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        inputClassName,
        className
      )}
      ref={ref}
      {...props}
    />
  )
})

Input.displayName = "Input"

export const AppInput = React.forwardRef(({ className, type, ...props }, ref) => {
  return (
    <Input
      ref={ref}
      type={type}
      className={cn(
        "border-border bg-card text-foreground " +
          "placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 " +
          "focus-visible:ring-app-iris focus-visible:ring-offset-0",
        className
      )}
      {...props}
    />
  )
})

AppInput.displayName = "AppInput"
