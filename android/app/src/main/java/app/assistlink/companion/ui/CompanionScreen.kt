package app.assistlink.companion.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.assistlink.companion.R

private val Ink950 = Color(0xFF050B16)
private val Ink900 = Color(0xFF081120)
private val Brand = Color(0xFF22D3EE)
private val Good = Color(0xFF34D399)
private val Warn = Color(0xFFFBBF24)
private val Danger = Color(0xFFFB7185)

@Composable
fun CompanionTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = Brand,
            background = Ink950,
            surface = Ink900,
            onPrimary = Ink950,
        ),
        content = content,
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CompanionScreen(
    viewModel: CompanionViewModel,
    onRequestScreenShare: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onStopSharing: () -> Unit,
) {
    val state by viewModel.state.collectAsState()

    Scaffold(
        containerColor = Ink950,
        topBar = {
            TopAppBar(
                title = { Text("AssistLink", fontWeight = FontWeight.SemiBold) },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Ink900,
                    titleContentColor = Color.White,
                ),
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            StatusCard(status = state.statusLine, inSession = state.sessionId != null)

            if (state.sessionId == null) {
                JoinCard(state, viewModel)
            } else {
                SessionCard(
                    state = state,
                    onRequestScreenShare = onRequestScreenShare,
                    onStopSharing = onStopSharing,
                    onOpenAccessibilitySettings = onOpenAccessibilitySettings,
                    viewModel = viewModel,
                )
            }

            DeviceCard(state)

            Disclaimer()
        }
    }
}

@Composable
private fun StatusCard(status: String, inSession: Boolean) {
    Card(colors = CardDefaults.cardColors(containerColor = Ink900)) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(10.dp)
                    .background(if (inSession) Good else Color(0xFF475569), CircleShape),
            )
            Spacer(Modifier.width(12.dp))
            Text(status, color = Color(0xFFE2E8F0), fontSize = 14.sp)
        }
    }
}

@Composable
private fun JoinCard(state: UiState, viewModel: CompanionViewModel) {
    Card(colors = CardDefaults.cardColors(containerColor = Ink900)) {
        Column(Modifier.padding(16.dp)) {
            Text("Join a session", fontWeight = FontWeight.SemiBold, color = Color.White)
            Spacer(Modifier.height(4.dp))
            Text(
                "Enter the code the support agent reads to you. Joining does not grant any access.",
                fontSize = 12.sp,
                color = Color(0xFF94A3B8),
            )
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = state.code,
                onValueChange = viewModel::onCodeChange,
                label = { Text("Session code") },
                placeholder = { Text("XXXX-XXXX") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                textStyle = MaterialTheme.typography.titleLarge.copy(fontFamily = FontFamily.Monospace),
            )
            if (state.joinError != null) {
                Spacer(Modifier.height(8.dp))
                Text(state.joinError, color = Danger, fontSize = 12.sp)
            }
            Spacer(Modifier.height(12.dp))
            Button(
                onClick = viewModel::join,
                enabled = !state.joining,
                modifier = Modifier.fillMaxWidth(),
            ) {
                if (state.joining) {
                    CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp, color = Ink950)
                } else {
                    Text("Join session")
                }
            }
        }
    }
}

@Composable
private fun SessionCard(
    state: UiState,
    onRequestScreenShare: () -> Unit,
    onStopSharing: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    viewModel: CompanionViewModel,
) {
    Card(colors = CardDefaults.cardColors(containerColor = Ink900)) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Session ", color = Color(0xFF94A3B8), fontSize = 13.sp)
                Text(
                    state.sessionCode ?: "—",
                    color = Color.White,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = FontFamily.Monospace,
                )
            }
            Spacer(Modifier.height(14.dp))

            CapabilityRow(
                title = "Screen viewing",
                body = "Android will show its own dialog. Nothing is captured until you accept it.",
                granted = state.screenGranted,
                actionLabel = if (state.screenGranted) "Stop sharing" else "Allow screen share",
                enabled = !state.paused,
                onAction = if (state.screenGranted) onStopSharing else onRequestScreenShare,
            )

            Spacer(Modifier.height(10.dp))

            CapabilityRow(
                title = "Input assistance",
                body = if (state.accessibilityEnabled)
                    "The service is enabled. Approving lets the agent send taps and swipes."
                else
                    "Not enabled. Open Android Settings → Accessibility and turn on AssistLink.",
                granted = state.inputGranted,
                actionLabel = when {
                    !state.accessibilityEnabled -> "Open Accessibility settings"
                    state.inputGranted -> "Revoke input"
                    else -> "Allow input"
                },
                enabled = !state.paused,
                onAction = when {
                    !state.accessibilityEnabled -> onOpenAccessibilitySettings
                    state.inputGranted -> viewModel::revokeInput
                    else -> viewModel::grantInput
                },
            )

            Spacer(Modifier.height(14.dp))

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = if (state.paused) viewModel::resume else viewModel::pauseForMe,
                    modifier = Modifier.weight(1f),
                ) {
                    Text(if (state.paused) "Resume" else "Pause")
                }
                Button(
                    onClick = viewModel::endSession,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color(0xFF4C0519),
                        contentColor = Danger,
                    ),
                    modifier = Modifier.weight(1f),
                ) {
                    Text("End session")
                }
            }
        }
    }
}

@Composable
private fun CapabilityRow(
    title: String,
    body: String,
    granted: Boolean,
    actionLabel: String,
    enabled: Boolean,
    onAction: () -> Unit,
) {
    Column(
        Modifier
            .fillMaxWidth()
            .background(Color(0xFF0F1E33), RoundedCornerShape(12.dp))
            .padding(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(title, color = Color.White, fontWeight = FontWeight.Medium, fontSize = 14.sp)
            Spacer(Modifier.weight(1f))
            Text(
                if (granted) "ON" else "OFF",
                color = if (granted) Good else Color(0xFF64748B),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
            )
        }
        Spacer(Modifier.height(4.dp))
        Text(body, color = Color(0xFF94A3B8), fontSize = 11.5.sp)
        Spacer(Modifier.height(8.dp))
        TextButton(onClick = onAction, enabled = enabled) { Text(actionLabel) }
    }
}

@Composable
private fun DeviceCard(state: UiState) {
    Card(colors = CardDefaults.cardColors(containerColor = Ink900)) {
        Column(Modifier.padding(16.dp)) {
            Text("This device", fontWeight = FontWeight.SemiBold, color = Color.White)
            Spacer(Modifier.height(8.dp))
            InfoRow("Model", state.model)
            InfoRow("Android", state.androidVersion)
            InfoRow("Fingerprint", state.fingerprint)
            InfoRow("Accessibility service", if (state.accessibilityEnabled) "Enabled" else "Not enabled")
        }
    }
}

@Composable
private fun InfoRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
        Text(label, color = Color(0xFF64748B), fontSize = 12.sp, modifier = Modifier.weight(1f))
        Text(
            value,
            color = Color(0xFFCBD5E1),
            fontSize = 12.sp,
            fontFamily = if (label == "Fingerprint") FontFamily.Monospace else FontFamily.Default,
        )
    }
}

@Composable
private fun Disclaimer() {
    Text(
        "AssistLink never bypasses Android security dialogs, never runs without a visible " +
            "indicator, and cannot unlock a locked device. Screen recording cannot capture " +
            "apps that block screenshots.",
        color = Color(0xFF475569),
        fontSize = 10.5.sp,
        lineHeight = 15.sp,
        modifier = Modifier.padding(top = 4.dp),
    )
}
