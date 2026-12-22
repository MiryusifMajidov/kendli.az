package az.sifte.feature.auth

import androidx.lifecycle.SavedStateHandle
import az.sifte.core.network.AppConfig
import az.sifte.core.network.ClientConfig
import az.sifte.core.network.LoginOptions
import az.sifte.core.network.SessionManager
import az.sifte.core.network.TokenStore
import az.sifte.core.network.Tokens
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.mockk
import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class LoginViewModelTest {
    private class MemoryStore(var tokens: Tokens? = null) : TokenStore {
        override suspend fun read() = tokens
        override suspend fun write(tokens: Tokens?) { this.tokens = tokens }
    }

    private val store = MemoryStore()
    private val session = SessionManager(store)
    private val api = mockk<AuthApi>()
    private val appConfig = mockk<AppConfig>()
    private val token = GoogleAccountPicker { AccountResult.Token("id-token") }

    private fun offer(googleClientId: String? = "test-client", phone: Boolean = false) =
        coEvery { appConfig.load(any()) } returns ClientConfig(LoginOptions(googleClientId, phone))

    private fun viewModel(saved: SavedStateHandle = SavedStateHandle()) = LoginViewModel(api, session, saved, appConfig)

    @Before fun setUp() { Dispatchers.setMain(UnconfinedTestDispatcher()); offer() }
    @After fun tearDown() = Dispatchers.resetMain()

    @Test fun `offers only what the server offers`() {
        viewModel().state.value.let { assertEquals("test-client", it.googleClientId); assertFalse(it.phoneOffered) }
        offer(googleClientId = null, phone = true)
        viewModel().state.value.let { assertNull(it.googleClientId); assertTrue(it.phoneOffered) }
    }

    @Test fun `options can be loaded again after a failure`() {
        coEvery { appConfig.load(any()) } throws IOException("offline")
        val vm = viewModel()
        assertTrue(vm.state.value.optionsFailed)
        offer()
        vm.loadOptions()
        assertFalse(vm.state.value.optionsFailed)
        assertEquals("test-client", vm.state.value.googleClientId)
    }

    @Test fun `a returning user is signed in and done`() {
        coEvery { api.signInWithGoogle("id-token") } returns AccountSignedIn("a", "r")
        var askedFor: String? = null
        val vm = viewModel()
        vm.signInWithGoogle { clientId -> askedFor = clientId; AccountResult.Token("id-token") }
        assertEquals("test-client", askedFor)
        assertEquals(Tokens("a", "r"), store.tokens)
        assertTrue(vm.state.value.done)
    }

    @Test fun `a new user confirms the name from Google, also after process death`() {
        coEvery { api.signInWithGoogle(any()) } returns AccountSignedIn("a", "r", isNewUser = true, suggestedName = "Əli Məmmədov")
        val saved = SavedStateHandle()
        val vm = viewModel(saved)
        vm.signInWithGoogle(token)
        assertEquals(LoginStep.Name, vm.state.value.step)
        assertEquals("Əli Məmmədov", vm.state.value.name)
        assertFalse(vm.state.value.done)

        vm.onNameChange("Əli")
        val restored = viewModel(SavedStateHandle(saved.keys().associateWith { saved.get<Any?>(it) }))
        assertEquals(LoginStep.Name, restored.state.value.step)
        assertEquals("Əli", restored.state.value.name)

        coEvery { api.updateName(any()) } returns Unit
        restored.saveName()
        coVerify { api.updateName("Əli") }
        assertTrue(restored.state.value.done)
    }

    @Test fun `a new user without a name on Google gets an empty field`() {
        coEvery { api.signInWithGoogle(any()) } returns AccountSignedIn("a", "r", isNewUser = true)
        val vm = viewModel()
        vm.signInWithGoogle(token)
        assertEquals(LoginStep.Name, vm.state.value.step)
        assertEquals("", vm.state.value.name)
    }

    @Test fun `closing Google's window says nothing`() {
        val vm = viewModel()
        vm.signInWithGoogle { AccountResult.Cancelled }
        assertNull(vm.state.value.googleError)
        assertFalse(vm.state.value.busy)
        coVerify(exactly = 0) { api.signInWithGoogle(any()) }
    }

    @Test fun `problems on the phone are explained`() {
        val vm = viewModel()
        mapOf(
            AccountResult.NoAccount to AuthError.GoogleNoAccount,
            AccountResult.Unavailable to AuthError.GoogleUnavailable,
            AccountResult.Failed to AuthError.GoogleFailed,
        ).forEach { (result, error) ->
            vm.signInWithGoogle { result }
            assertEquals(error, vm.state.value.googleError)
            assertFalse(vm.state.value.busy)
        }
    }

    @Test fun `server and network errors are explained and nobody is signed in`() {
        val vm = viewModel()
        mapOf(
            AuthApiException(401, "google_token_invalid") to AuthError.GoogleFailed,
            AuthApiException(403, "account_blocked") to AuthError.Blocked,
            AuthNetworkException(IOException()) to AuthError.Network,
        ).forEach { (failure, error) ->
            coEvery { api.signInWithGoogle(any()) } throws failure
            vm.signInWithGoogle(token)
            assertEquals(error, vm.state.value.googleError)
        }
        assertNull(store.tokens)
    }

    @Test fun `a server that stopped offering Google is asked again`() {
        val vm = viewModel()
        coEvery { api.signInWithGoogle(any()) } throws AuthApiException(404, "google_login_disabled")
        offer(googleClientId = null)
        vm.signInWithGoogle(token)
        coVerify { appConfig.load(true) }
        assertNull(vm.state.value.googleClientId)
    }

    @Test fun `a second tap while Google's window is open is ignored`() {
        val answer = CompletableDeferred<AccountResult>()
        var opened = 0
        val vm = viewModel()
        repeat(2) { vm.signInWithGoogle { opened++; answer.await() } }
        assertTrue(vm.state.value.googleSigningIn)
        answer.complete(AccountResult.Cancelled)
        assertEquals(1, opened)
        assertFalse(vm.state.value.googleSigningIn)
    }

    @Test fun `phone sign-in still works where it is offered`() {
        offer(phone = true)
        coEvery { api.requestOtp(any(), any()) } returns OtpRequested()
        val vm = viewModel()
        vm.onPhoneChange("501234567")
        vm.sendCode()
        assertEquals(LoginStep.Code, vm.state.value.step)
    }

    @Test fun `leaving the account is noticed, starting signed out is not`() = runTest(UnconfinedTestDispatcher()) {
        var signOuts = 0
        backgroundScope.launch { session.onEachSignOut { signOuts++ } }
        session.restore()
        assertEquals(0, signOuts)
        session.signIn(Tokens("a", "r"))
        assertEquals(0, signOuts)
        session.signOut()
        assertEquals(1, signOuts)
    }

    @Test fun `the name Apple gives once survives a failed request`() {
        val names = ArrayDeque(listOf<String?>("Əli Məmmədov", null))
        val apple = AppleAccountPicker { AccountResult.Token("apple-token", names.removeFirst()) }
        coEvery { api.signInWithApple("apple-token", any()) } throws AuthNetworkException(IOException("offline"))
        val vm = viewModel()
        vm.signInWithApple(apple)
        assertEquals(AuthError.Network, vm.state.value.googleError)
        assertFalse(vm.state.value.busy)
        coEvery { api.signInWithApple("apple-token", any()) } returns AccountSignedIn("a", "r", isNewUser = true)
        vm.signInWithApple(apple)
        assertEquals(LoginStep.Name, vm.state.value.step)
        assertEquals("Əli Məmmədov", vm.state.value.name)
        assertEquals(Tokens("a", "r"), store.tokens)
    }
}
