package az.sifte.core.network

import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.alloc
import kotlinx.cinterop.memScoped
import kotlinx.cinterop.ptr
import kotlinx.cinterop.value
import kotlinx.serialization.json.Json
import platform.CoreFoundation.CFDictionaryCreateMutable
import platform.CoreFoundation.CFDictionarySetValue
import platform.CoreFoundation.CFMutableDictionaryRef
import platform.CoreFoundation.CFRelease
import platform.CoreFoundation.CFTypeRefVar
import platform.CoreFoundation.kCFBooleanTrue
import platform.CoreFoundation.kCFTypeDictionaryKeyCallBacks
import platform.CoreFoundation.kCFTypeDictionaryValueCallBacks
import platform.Foundation.CFBridgingRelease
import platform.Foundation.CFBridgingRetain
import platform.Foundation.NSData
import platform.Foundation.NSString
import platform.Foundation.NSUTF8StringEncoding
import platform.Foundation.NSUserDefaults
import platform.Foundation.create
import platform.Foundation.dataUsingEncoding
import platform.Security.SecItemAdd
import platform.Security.SecItemCopyMatching
import platform.Security.SecItemDelete
import platform.Security.errSecSuccess
import platform.Security.kSecAttrAccessible
import platform.Security.kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
import platform.Security.kSecAttrAccount
import platform.Security.kSecAttrService
import platform.Security.kSecClass
import platform.Security.kSecClassGenericPassword
import platform.Security.kSecMatchLimit
import platform.Security.kSecMatchLimitOne
import platform.Security.kSecReturnData
import platform.Security.kSecValueData

/** Tokens as one JSON item in the keychain, readable only on this device. */
@OptIn(ExperimentalForeignApi::class)
internal class KeychainTokenStore : TokenStore {
    init {
        // Keychain items outlive the app: without this a reinstall would open the previous owner's account.
        val defaults = NSUserDefaults.standardUserDefaults
        if (!defaults.boolForKey(INSTALLED)) {
            delete()
            defaults.setBool(true, INSTALLED)
        }
    }

    override suspend fun read(): Tokens? = memScoped {
        val result = alloc<CFTypeRefVar>()
        val status = withQuery({
            CFDictionarySetValue(it, kSecReturnData, kCFBooleanTrue)
            CFDictionarySetValue(it, kSecMatchLimit, kSecMatchLimitOne)
        }) { SecItemCopyMatching(it, result.ptr) }
        if (status != errSecSuccess) return@memScoped null
        val data = CFBridgingRelease(result.value) as? NSData ?: return@memScoped null
        val text = NSString.create(data, NSUTF8StringEncoding)?.toString() ?: return@memScoped null
        runCatching { Json.decodeFromString<Tokens>(text) }.getOrNull()
    }

    override suspend fun write(tokens: Tokens?) {
        delete()
        if (tokens == null) return
        val data = NSString.create(string = Json.encodeToString(tokens)).dataUsingEncoding(NSUTF8StringEncoding)
        val value = CFBridgingRetain(data)
        val status = withQuery({
            CFDictionarySetValue(it, kSecValueData, value)
            CFDictionarySetValue(it, kSecAttrAccessible, kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly)
        }) { SecItemAdd(it, null) }
        CFRelease(value)
        check(status == errSecSuccess) { "keychain write failed: $status" }
    }

    private fun delete() {
        withQuery({}) { SecItemDelete(it) }
    }

    /** Runs [block] with the dictionary that names our item, plus what [extra] adds. */
    private fun withQuery(extra: (CFMutableDictionaryRef?) -> Unit, block: (CFMutableDictionaryRef?) -> Int): Int {
        val query = CFDictionaryCreateMutable(null, 0, kCFTypeDictionaryKeyCallBacks.ptr, kCFTypeDictionaryValueCallBacks.ptr)
        val service = CFBridgingRetain(SERVICE)
        val account = CFBridgingRetain(ACCOUNT)
        CFDictionarySetValue(query, kSecClass, kSecClassGenericPassword)
        CFDictionarySetValue(query, kSecAttrService, service)
        CFDictionarySetValue(query, kSecAttrAccount, account)
        extra(query)
        return try {
            block(query)
        } finally {
            CFRelease(query)
            CFRelease(service)
            CFRelease(account)
        }
    }

    private companion object {
        const val SERVICE = "az.sifte.app"
        const val ACCOUNT = "tokens"
        const val INSTALLED = "installed"
    }
}
