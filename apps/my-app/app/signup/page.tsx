"use client";

import Header from "@/components/LandingPage/Header";
import MockCanvas from "@/components/LandingPage/MockCanvas";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "next/navigation";
import { BACKEND_URL } from "@/config";
import { FormEvent, useRef, useState } from "react";
import axios from "axios";
import { toast, Toaster } from "sonner";

export default function CardDemo() {
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function signup(e?: FormEvent) {
    if (e) e.preventDefault();

    const name = nameRef.current?.value?.trim();
    const email = emailRef.current?.value?.trim();
    const password = passwordRef.current?.value;

    if (!name || !email || !password) {
      toast.warning("Please fill out all fields");
      return;
    }

    if (!BACKEND_URL) {
      toast.error("Backend URL is not configured");
      return;
    }

    setLoading(true);
    try {
      const baseUrl = BACKEND_URL.replace(/\/+$/, "");
      await axios.post(`${baseUrl}/signup`, { name, email, password });
      toast.success("You have successfully signed up");
      setTimeout(() => {
        router.push("/login");
      }, 800);
    } catch (error) {
      console.error("Signup failed:", error);
      toast.error("User exist try again");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <Header />
      <Toaster position="top-right" richColors />
      <div className="bg-black min-h-screen grid grid-cols-6 gap-4 items-center">
        <div className="w-full p-20 col-span-3 hidden lg:block">
          <MockCanvas />
        </div>
        <div className="lg:col-span-3 col-span-6">
          <div className="bg-black flex justify-center items-center min-h-screen px-4">
            <Card className="bg-gray-900 border-none w-full max-w-sm">
              <CardHeader>
                <CardTitle className="text-white">Create new account</CardTitle>
                <CardDescription>
                  Create a new account — enter your email below to get started
                </CardDescription>
                <CardAction>
                  <Button
                    type="button"
                    className="text-white cursor-pointer"
                    variant="link"
                    onClick={() => router.push("/login")}
                  >
                    Log In
                  </Button>
                </CardAction>
              </CardHeader>
              <form onSubmit={signup}>
                <CardContent>
                  <div className="flex flex-col gap-6">
                    <div className="grid gap-2">
                      <Label className="text-white" htmlFor="name">
                        Name
                      </Label>
                      <Input
                        ref={nameRef}
                        className="text-white"
                        id="name"
                        type="text"
                        placeholder="john_doe"
                        required
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label className="text-white" htmlFor="email">
                        Email
                      </Label>
                      <Input
                        ref={emailRef}
                        className="text-white"
                        id="email"
                        type="email"
                        placeholder="john_doe@example.com"
                        required
                      />
                    </div>
                    <div className="grid gap-2">
                      <div className="flex items-center">
                        <Label className="text-white" htmlFor="password">
                          Password
                        </Label>
                      </div>
                      <Input
                        ref={passwordRef}
                        className="text-white"
                        id="password"
                        type="password"
                        placeholder="*******"
                        required
                      />
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="flex-col gap-2 pt-6">
                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full cursor-pointer bg-gray-950"
                  >
                    {loading ? "Signing up..." : "Signup"}
                  </Button>
                </CardFooter>
              </form>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
