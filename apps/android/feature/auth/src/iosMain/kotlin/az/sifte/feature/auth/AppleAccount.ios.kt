package az.sifte.feature.auth

import az.sifte.core.ui.topViewController
import kotlin.coroutines.resume
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import platform.AuthenticationServices.ASAuthorization
import platform.AuthenticationServices.ASAuthorizationAppleIDCredential
import platform.AuthenticationServices.ASAuthorizationAppleIDProvider
import platform.AuthenticationServices.ASAuthorizationController
import platform.AuthenticationServices.ASAuthorizationControllerDelegateProtocol
import platform.AuthenticationServices.ASAuthorizationControllerPresentationContextProvidingProtocol
import platform.AuthenticationServices.ASAuthorizationErrorCanceled
import platform.AuthenticationServices.ASAuthorizationScopeEmail
import platform.AuthenticationServices.ASAuthorizationScopeFullName
import platform.AuthenticationServices.ASPresentationAnchor
import platform.Foundation.NSError
import platform.Foundation.NSPersonNameComponentsFormatter
import platform.Foundation.NSString
import platform.Foundation.NSUTF8StringEncoding
import platform.Foundation.create
import platform.UIKit.UIWindow
import platform.darwin.NSObject

internal fun keyWindow(): UIWindow? = topViewController()?.view?.window

private object NativeApplePicker : AppleAccountPicker {
    /** The controller only holds its delegate weakly, so it is kept here until it answers. */
    private var running: Delegate? = null

    override suspend fun pick(): AccountResult = withContext(Dispatchers.Main) {
        suspendCancellableCoroutine { waiting ->
            val request = ASAuthorizationAppleIDProvider().createRequest().apply {
                requestedScopes = listOf(ASAuthorizationScopeFullName, ASAuthorizationScopeEmail)
            }
            val delegate = Delegate { result ->
                running = null
                if (waiting.isActive) waiting.resume(result)
            }
            running = delegate
            ASAuthorizationController(authorizationRequests = listOf(request)).apply {
                this.delegate = delegate
                presentationContextProvider = delegate
                performRequests()
            }
        }
    }

    private class Delegate(private val onResult: (AccountResult) -> Unit) :
        NSObject(), ASAuthorizationControllerDelegateProtocol, ASAuthorizationControllerPresentationContextProvidingProtocol {

        override fun authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization: ASAuthorization) {
            val credential = didCompleteWithAuthorization.credential as? ASAuthorizationAppleIDCredential
            val token = credential?.identityToken?.let { NSString.create(it, NSUTF8StringEncoding)?.toString() }
            val code = credential?.authorizationCode?.let { NSString.create(it, NSUTF8StringEncoding)?.toString() }
            val name = credential?.fullName?.let { NSPersonNameComponentsFormatter().stringFromPersonNameComponents(it) }
            onResult(if (token == null) AccountResult.Failed else AccountResult.Token(token, name?.takeIf { it.isNotBlank() }, code))
        }

        override fun authorizationController(controller: ASAuthorizationController, didCompleteWithError: NSError) {
            onResult(if (didCompleteWithError.code == ASAuthorizationErrorCanceled) AccountResult.Cancelled else AccountResult.Failed)
        }

        override fun presentationAnchorForAuthorizationController(controller: ASAuthorizationController): ASPresentationAnchor =
            keyWindow() ?: UIWindow()
    }
}

internal actual val appleAccountPicker: AppleAccountPicker? = NativeApplePicker
