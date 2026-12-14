"use client"

import { useMutation } from "@tanstack/react-query"
import { type ClipboardEvent, type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { ArrowRight, Eye, EyeOff, LoaderCircle, Lock, Mail } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { confirmLoginCode, identifyLogin, login, requestLoginCode, requestPasswordReset, type LoginCodeDeliveryChannel } from "@/lib/api/auth"
import { getApiErrorMessage } from "@/lib/api/errors"
import { isAuthenticated } from "@/lib/auth/session"
import { finishPortalLogin, type Portal } from "@/lib/fleet-portal"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getPostLoginPath } from "@/lib/navigation"
import { cn } from "@/lib/utils"
import styles from "./login.module.css"

const CPF_MAX_DIGITS = 11

function isCpfLike(value: string) {
  return value.length > 0 && /^[\d.\s-]+$/.test(value)
}

function formatCpf(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, CPF_MAX_DIGITS)

  if (digits.length <= 3) return digits
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`
  }

  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`
}

function normalizeLoginIdentifier(value: string) {
  const trimmedValue = value.trim()

  return isCpfLike(trimmedValue)
    ? trimmedValue.replace(/\D/g, "")
    : trimmedValue
}

function formatLoginIdentifierInput(nextValue: string, currentValue: string) {
  if (!nextValue || isCpfLike(nextValue)) {
    return formatCpf(nextValue)
  }

  if (isCpfLike(currentValue)) {
    return nextValue.replace(/[.\s-]/g, "")
  }

  return nextValue
}

function getLoginDestination() {
  return typeof window === "undefined" ? "/" : getPostLoginPath(window.location.search)
}

export default function LoginPage() {
  const router = useRouter()
  const [portal, setPortal] = useState<Portal>(() => typeof window !== "undefined" && (window.location.hostname.startsWith("frotas.") || new URLSearchParams(window.location.search).get("portal") === "frotas" || new URLSearchParams(window.location.search).get("redirectTo")?.startsWith("/frotas")) ? "frotas" : "condominios")
  useEffect(() => { window.dispatchEvent(new CustomEvent("depclean:portal", { detail: { portal: portal === "frotas" ? "frotas" : "crm" } })) }, [portal])
  const [showPassword, setShowPassword] = useState(false)
  const [identifier, setIdentifier] = useState("")
  const [loginStep, setLoginStep] = useState<"identifier" | "password">("identifier")
  const [identifySubmitting, setIdentifySubmitting] = useState(false)
  const [password, setPassword] = useState("")
  const [rememberMe, setRememberMe] = useState(true)
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false)
  const [resetIdentifier, setResetIdentifier] = useState("")
  const [resetSubmitting, setResetSubmitting] = useState(false)
  const [loginCodeOpen, setLoginCodeOpen] = useState(false)
  const [loginCodeIdentifier, setLoginCodeIdentifier] = useState("")
  const [loginCodeChannel, setLoginCodeChannel] = useState<LoginCodeDeliveryChannel>("whatsapp")
  const [loginCode, setLoginCode] = useState("")
  const [loginCodeSubmitting, setLoginCodeSubmitting] = useState(false)
  const loginCodeInputRefs = useRef<Array<HTMLInputElement | null>>([])
  const loginCodeChannelLabel = loginCodeChannel === "email" ? "e-mail" : "WhatsApp"

  const loginMutation = useMutation({
    mutationFn: login,
    onSuccess: async (response) => {
      try { await finishPortalLogin(response, portal, rememberMe) }
      catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível abrir o portal.") }
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Não foi possível entrar."))
    },
  })

  useEffect(() => {
    if (isAuthenticated()) {
      router.replace(getLoginDestination())
    }
  }, [router])

  useEffect(() => {
    if (!loginCodeOpen) return
    window.setTimeout(() => loginCodeInputRefs.current[0]?.focus(), 0)
  }, [loginCodeOpen])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedIdentifier = normalizeLoginIdentifier(identifier)

    if (!normalizedIdentifier) {
      toast.error("Informe seu e-mail ou CPF para continuar.")
      return
    }

    if (loginStep === "identifier") {
      setIdentifySubmitting(true)
      try {
        const response = await identifyLogin({ identifier: normalizedIdentifier })
        if (response.data.authMode === "code") {
          const codeResponse = await requestLoginCode({ identifier: normalizedIdentifier })
          const deliveryChannel = codeResponse.data.deliveryChannel ?? response.data.codeDeliveryChannel ?? "whatsapp"
          setLoginCodeIdentifier(normalizedIdentifier)
          setLoginCodeChannel(deliveryChannel)
          setLoginCode("")
          setLoginCodeOpen(true)
          toast.success(deliveryChannel === "email" ? "Enviamos um código por e-mail." : "Enviamos um código pelo WhatsApp.")
        } else {
          setLoginStep("password")
          setPassword("")
        }
      } catch (error) {
        toast.error(getApiErrorMessage(error, "Não foi possível avançar."))
      } finally {
        setIdentifySubmitting(false)
      }
      return
    }

    if (!password.trim()) {
      toast.error("Informe sua senha.")
      return
    }

    loginMutation.mutate({
      identifier: normalizedIdentifier,
      password,
    })
  }

  const updateLoginCode = (value: string) => {
    setLoginCode(value.replace(/\D/g, "").slice(0, 6))
  }

  const handleLoginCodeDigitChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, "").slice(-1)
    const digits = loginCode.padEnd(6, " ").split("")
    digits[index] = digit || " "
    updateLoginCode(digits.join("").replace(/\s/g, ""))

    if (digit && index < 5) {
      loginCodeInputRefs.current[index + 1]?.focus()
    }
  }

  const handleLoginCodeKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace" && !loginCode[index] && index > 0) {
      loginCodeInputRefs.current[index - 1]?.focus()
    }
  }

  const handleLoginCodePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault()
    const pastedCode = event.clipboardData.getData("text")
    updateLoginCode(pastedCode)
    const nextIndex = Math.min(pastedCode.replace(/\D/g, "").length, 5)
    loginCodeInputRefs.current[nextIndex]?.focus()
  }

  const handleConfirmLoginCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (loginCode.length !== 6) {
      toast.error("Informe os 6 dígitos do código de acesso.")
      return
    }

    setLoginCodeSubmitting(true)
    try {
      const response = await confirmLoginCode({
        identifier: loginCodeIdentifier || normalizeLoginIdentifier(identifier),
        code: loginCode,
      })
      setLoginCodeOpen(false)
      await finishPortalLogin(response, portal, rememberMe)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Código inválido ou expirado."))
    } finally {
      setLoginCodeSubmitting(false)
    }
  }

  const handleRequestPasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const resetLoginIdentifier = normalizeLoginIdentifier(resetIdentifier || identifier)

    if (!resetLoginIdentifier) {
      toast.error("Informe seu e-mail ou CPF para recuperar a senha.")
      return
    }

    setResetSubmitting(true)
    try {
      await requestPasswordReset({ identifier: resetLoginIdentifier })
      toast.success("Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.")
      setForgotPasswordOpen(false)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Não foi possível solicitar a redefinição de senha."))
    } finally {
      setResetSubmitting(false)
    }
  }

  return (
    <main
      className="relative min-h-dvh overflow-x-hidden bg-[#f4f5f2] lg:h-dvh lg:overflow-hidden"
    >
      <div aria-hidden="true" className={styles.background} data-testid="login-background" data-portal={portal}>
        <div data-login-scenery="condominios" className={cn(styles.scenery, styles.condominiumScenery)} style={{ backgroundImage: "url('/login/depclean-mundo-condominios-4d6990a69e00.webp')", opacity: portal === "condominios" ? 1 : 0 }} />
        <div data-login-scenery="frotas" className={styles.scenery} style={{ backgroundImage: "url('/login/depclean-mundo-frotas-8adf7058046a.webp')", opacity: portal === "frotas" ? 1 : 0 }} />
        <div className={styles.overlay} data-testid="login-overlay" />
      </div>

      <div className="relative z-10 grid min-h-dvh grid-cols-1 px-5 pb-4 pt-6 sm:px-8 sm:py-6 lg:h-full lg:min-h-0 lg:px-0 lg:py-0">
        <section className="relative flex min-h-[calc(100dvh-2.5rem)] flex-col items-center sm:min-h-[calc(100dvh-3rem)] lg:h-full lg:min-h-0 lg:px-[4vw] xl:px-[5vw]">
          <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center py-20">
            <Card className="w-full max-w-[400px] rounded-[24px] border border-[#dfe3df] bg-white/90 py-0 shadow-[0_20px_52px_rgba(15,23,42,0.10)] sm:max-w-[430px] sm:rounded-[28px] lg:max-w-[440px] xl:max-w-[470px] 2xl:max-w-[520px]">
              <CardContent
                className={cn(
                  "px-5 sm:px-7 lg:px-8 xl:px-9 2xl:px-12",
                  loginStep === "identifier"
                    ? "pb-5 pt-6 sm:pb-6 sm:pt-7 lg:pb-6 lg:pt-7 xl:pb-7 xl:pt-8 2xl:pb-8 2xl:pt-9"
                    : "pb-6 pt-8 sm:pb-7 sm:pt-9 lg:pb-7 lg:pt-10 xl:pb-8 xl:pt-10 2xl:pb-10 2xl:pt-12",
                )}
              >
                <div className="mb-6 flex justify-center">
                  <Image
                    data-testid="login-logo"
                    src="/logo-depclean.png"
                    alt="Depclean"
                    width={280}
                    height={91}
                    priority
                    className="h-auto w-[165px] object-contain sm:w-[190px] lg:w-[200px]"
                  />
                </div>
                <Tabs value={portal} onValueChange={(value) => setPortal(value as Portal)} className="mb-6">
                  <TabsList className="h-11 w-full bg-[#f3f4f6]"><TabsTrigger value="condominios">Condomínios</TabsTrigger><TabsTrigger value="frotas">Frotas</TabsTrigger></TabsList>
                </Tabs>
                <form
                  autoComplete="off"
                  noValidate
                  onSubmit={handleSubmit}
                  className={cn(loginStep === "identifier" ? "space-y-2.5" : "space-y-4 2xl:space-y-5")}
                >
                  <div className="space-y-2">
                    <Label htmlFor="identifier">E-mail ou CPF</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="identifier"
                        type="text" autoComplete="username"
                        value={identifier}
                        onChange={(event) => {
                          setIdentifier(
                            formatLoginIdentifierInput(event.target.value, identifier),
                          )
                          setPassword("")
                          setLoginStep("identifier")
                        }}
                        placeholder="E-mail ou CPF"
                        className="h-12 rounded-xl border-border bg-white/70 pl-12 pr-4 text-base shadow-none focus-visible:ring-2 focus-visible:ring-primary/20 2xl:h-[54px]"
                        disabled={loginMutation.isPending || identifySubmitting}
                        required
                      />
                    </div>
                  </div>

                  {loginStep === "password" && (
                  <div className="space-y-2">
                    <Label htmlFor="password">Senha</Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Digite sua senha"
                        className="h-12 rounded-xl border-border bg-white/70 pl-12 pr-12 text-base shadow-none focus-visible:ring-2 focus-visible:ring-primary/20 2xl:h-[54px]"
                        disabled={loginMutation.isPending || loginCodeSubmitting}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  )}

                  {loginStep === "password" && (
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                      <Checkbox
                        id="remember"
                        checked={rememberMe}
                        onCheckedChange={(checked) => setRememberMe(checked === true)}
                      />
                      <span>Manter conectado</span>
                    </label>
                    <button
                      type="button"
                      className="cursor-pointer font-medium text-primary transition-opacity hover:opacity-80"
                      onClick={() => {
                        setResetIdentifier(identifier)
                        setForgotPasswordOpen(true)
                      }}
                    >
                      Esqueci a senha
                    </button>
                  </div>
                  )}

                  <Button
                    type="submit"
                    className={cn(
                      "h-12 w-full rounded-xl text-base font-semibold shadow-none 2xl:h-14",
                      loginStep === "identifier" ? "mt-2 2xl:mt-3" : "mt-5 2xl:mt-7",
                    )}
                    disabled={loginMutation.isPending || loginCodeSubmitting || identifySubmitting}
                  >
                    {loginMutation.isPending || loginCodeSubmitting || identifySubmitting ? (
                      <span className="inline-flex items-center gap-2">
                        <LoaderCircle className="h-4 w-4 animate-spin" />
                        {loginStep === "identifier" ? "Avançando..." : "Entrando..."}
                      </span>
                    ) : (
                      <span className="relative flex w-full items-center justify-center">
                        {loginStep === "identifier" ? "Avançar" : "Entrar"}
                        <ArrowRight className="absolute right-0 h-5 w-5" />
                      </span>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>

          </div>

          <div className="absolute inset-x-0 bottom-0 flex justify-center pb-1 pt-2 sm:pb-3 lg:pb-7">
            <Image
              src="/logo-depclean-d.png"
              alt="Depclean"
              width={44}
              height={44}
              className="h-9 w-9 object-contain opacity-90 lg:h-10 lg:w-10"
            />
          </div>
        </section>
      </div>

      <Dialog open={loginCodeOpen} onOpenChange={setLoginCodeOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader className="space-y-1">
            <DialogTitle>Código de acesso</DialogTitle>
          </DialogHeader>
          <form autoComplete="off" noValidate onSubmit={handleConfirmLoginCode} className="space-y-4">
            <p className="-mt-2 text-sm text-muted-foreground">
              Informe o código enviado por {loginCodeChannelLabel} para continuar.
            </p>
            <div className="flex justify-start gap-2">
                {Array.from({ length: 6 }).map((_, index) => (
                  <Input
                    key={index}
                    ref={(element) => {
                      loginCodeInputRefs.current[index] = element
                    }}
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    value={loginCode[index] ?? ""}
                    onChange={(event) => handleLoginCodeDigitChange(index, event.target.value)}
                    onKeyDown={(event) => handleLoginCodeKeyDown(index, event)}
                    onPaste={handleLoginCodePaste}
                    className="h-12 w-12 shrink-0 rounded-xl px-0 text-center text-lg font-semibold sm:h-14 sm:w-14"
                    maxLength={1}
                    required
                  />
                ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setLoginCodeOpen(false)} disabled={loginCodeSubmitting}>
                Cancelar
              </Button>
              <Button type="submit" disabled={loginCodeSubmitting}>
                {loginCodeSubmitting ? "Validando..." : "Validar código"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={forgotPasswordOpen} onOpenChange={setForgotPasswordOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Recuperar senha</DialogTitle>
          </DialogHeader>
          <form autoComplete="off" noValidate onSubmit={handleRequestPasswordReset} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Informe seu e-mail para receber o link de redefinição.
            </p>
            <div className="space-y-2">
              <Label htmlFor="reset-identifier">E-mail ou CPF</Label>
              <Input
                id="reset-identifier"
                type="text" autoComplete="username"
                value={resetIdentifier}
                onChange={(event) => {
                  setResetIdentifier(
                    formatLoginIdentifierInput(event.target.value, resetIdentifier),
                  )
                }}
                placeholder="E-mail ou CPF"
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setForgotPasswordOpen(false)} disabled={resetSubmitting}>
                Cancelar
              </Button>
              <Button type="submit" disabled={resetSubmitting}>
                {resetSubmitting ? "Enviando..." : "Enviar link"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  )
}
