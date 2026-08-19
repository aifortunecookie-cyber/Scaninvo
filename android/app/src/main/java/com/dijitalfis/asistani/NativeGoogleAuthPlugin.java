package com.scaninvo;

import android.app.Activity;
import android.content.Intent;
import android.util.Log;

import androidx.annotation.NonNull;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.auth.api.signin.GoogleSignInStatusCodes;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.tasks.Task;

@CapacitorPlugin(name = "NativeGoogleAuth", requestCodes = { NativeGoogleAuthPlugin.RC_SIGN_IN })
public class NativeGoogleAuthPlugin extends Plugin {
    static final int RC_SIGN_IN = 9001;
    private static final String TAG = "NativeGoogleAuth";
    private GoogleSignInClient googleSignInClient;

    @Override
    public void load() {
        super.load();
        Activity activity = getActivity();
        String webClientId = activity.getString(R.string.default_web_client_id);

        GoogleSignInOptions.Builder builder =
            new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestEmail();

        if (webClientId != null && !webClientId.isEmpty()) {
            builder.requestIdToken(webClientId);
        }

        googleSignInClient = GoogleSignIn.getClient(activity, builder.build());
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        if (googleSignInClient == null) {
            call.reject("GoogleSignInClient not initialized");
            return;
        }

        saveCall(call);

        googleSignInClient
            .signOut()
            .addOnCompleteListener(task -> {
                if (!task.isSuccessful() && task.getException() != null) {
                    Log.w(TAG, "Pre sign-in signOut failed", task.getException());
                }
                Intent intent = googleSignInClient.getSignInIntent();
                startActivityForResult(call, intent, RC_SIGN_IN);
            });
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        if (googleSignInClient == null) {
            call.resolve();
            return;
        }

        googleSignInClient
            .signOut()
            .addOnCompleteListener(task -> call.resolve())
            .addOnFailureListener(error -> call.reject("sign_out_failed", error));
    }

    @Override
    protected void handleOnActivityResult(int requestCode, int resultCode, Intent data) {
        super.handleOnActivityResult(requestCode, resultCode, data);

        if (requestCode != RC_SIGN_IN) {
            return;
        }

        PluginCall call = getSavedCall();
        if (call == null) {
            return;
        }

        if (data == null) {
            call.reject("sign_in_failed", "missing_intent_data", null, null);
            call.release(getBridge());
            return;
        }

        Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
        try {
            GoogleSignInAccount account = task.getResult(ApiException.class);
            JSObject result = new JSObject();
            result.put("idToken", account != null ? account.getIdToken() : null);
            result.put("accessToken", account != null ? account.getServerAuthCode() : null);
            result.put("displayName", account != null ? account.getDisplayName() : null);
            result.put("email", account != null ? account.getEmail() : null);
            call.resolve(result);
        } catch (ApiException ex) {
            int status = ex.getStatusCode();
            if (status == CommonStatusCodes.CANCELED) {
                call.reject("sign_in_cancelled");
            } else {
                JSObject errorData = new JSObject();
                errorData.put("status", status);
                errorData.put("statusMessage", GoogleSignInStatusCodes.getStatusCodeString(status));
                errorData.put("message", ex.getMessage());
                call.reject("sign_in_failed", ex, errorData);
            }
        } finally {
            call.release(getBridge());
        }
    }
}
