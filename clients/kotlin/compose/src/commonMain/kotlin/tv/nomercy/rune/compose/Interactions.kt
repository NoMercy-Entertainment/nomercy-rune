// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.isSecondaryPressed
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.findRootCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import kotlinx.serialization.json.JsonObject
import tv.nomercy.rune.ActionData

// The numbers behind the gestures. A kit may change them; the timers are the ones of the page unless given.
public class RuneInteractionOptions(
    // How long a pointer or the center key is held for `longPress`.
    public val longPressMs: Long = 500,
    // How far a pointer travels for `swipe:<direction>`, in pixels.
    public val swipeThreshold: Float = 50f,
    public val timers: RuneTimers? = null,
    public val disabled: Boolean = false,
)

// The `on` map of a component: trigger name to action.
internal fun onMapOf(value: kotlinx.serialization.json.JsonElement?): Map<String, ActionData> {
    val obj = value as? JsonObject ?: return emptyMap()
    val map = LinkedHashMap<String, ActionData>()

    for ((name, item) in obj) ActionData.fromJson(item)?.let { map[name] = it }

    return map
}

// The web key names that a contract may use in `key:<name>`, as the keys of Compose: one table.
private val NAMED_KEYS: Map<String, Key> = buildMap {
    put("enter", Key.Enter)
    put("escape", Key.Escape)
    put("esc", Key.Escape)
    put(" ", Key.Spacebar)
    put("space", Key.Spacebar)
    put("tab", Key.Tab)
    put("delete", Key.Delete)
    put("backspace", Key.Backspace)
    put("home", Key.MoveHome)
    put("end", Key.MoveEnd)
    put("pageup", Key.PageUp)
    put("pagedown", Key.PageDown)
    put("arrowup", Key.DirectionUp)
    put("arrowdown", Key.DirectionDown)
    put("arrowleft", Key.DirectionLeft)
    put("arrowright", Key.DirectionRight)
    put("contextmenu", Key.Menu)

    listOf(
        Key.A, Key.B, Key.C, Key.D, Key.E, Key.F, Key.G, Key.H, Key.I, Key.J, Key.K, Key.L, Key.M,
        Key.N, Key.O, Key.P, Key.Q, Key.R, Key.S, Key.T, Key.U, Key.V, Key.W, Key.X, Key.Y, Key.Z,
    ).forEachIndexed { index, key -> put(('a' + index).toString(), key) }

    listOf(Key.Zero, Key.One, Key.Two, Key.Three, Key.Four, Key.Five, Key.Six, Key.Seven, Key.Eight, Key.Nine)
        .forEachIndexed { index, key -> put(index.toString(), key) }

    listOf(Key.F1, Key.F2, Key.F3, Key.F4, Key.F5, Key.F6, Key.F7, Key.F8, Key.F9, Key.F10, Key.F11, Key.F12)
        .forEachIndexed { index, key -> put("f${index + 1}", key) }
}

internal fun keyOfName(name: String): Key? = NAMED_KEYS[name.lowercase()]

// The keys that press: Enter and Space on a keyboard, the center key of a remote.
private val PRESS_KEYS = setOf(Key.Enter, Key.NumPadEnter, Key.Spacebar, Key.DirectionCenter)

internal fun swipeOf(dx: Float, dy: Float, threshold: Float): String? {
    if (maxOf(kotlin.math.abs(dx), kotlin.math.abs(dy)) < threshold) return null

    return if (kotlin.math.abs(dx) >= kotlin.math.abs(dy)) {
        if (dx < 0) "left" else "right"
    } else {
        if (dy < 0) "up" else "down"
    }
}

// Where a dragged component can be dropped: every component with `on.drop`, inside the app.
internal class DropRegistry {
    private val targets = mutableSetOf<Interactor>()

    fun add(target: Interactor) {
        targets.add(target)
    }

    fun remove(target: Interactor) {
        targets.remove(target)
    }

    fun hit(point: Offset, except: Interactor): Interactor? =
        targets.firstOrNull { it !== except && it.has("drop") && it.bounds()?.contains(point) == true }
}

// The runtime state of the triggers of one component. The modifiers below read it; nothing here draws.
internal class Interactor(
    var on: Map<String, ActionData>,
    var options: RuneInteractionOptions,
    var timers: RuneTimers,
    var disabled: Boolean,
    var run: (ActionData, String) -> Unit,
    val drops: DropRegistry,
) {
    var coords: LayoutCoordinates? = null

    private var timer: RuneTimerHandle? = null
    private var start: Offset? = null
    private var longFired = false
    private var dragging = false
    private var ignoring = false
    private var seen = false
    private var near = false
    private val held = mutableSetOf<Key>()

    fun has(trigger: String): Boolean = on[trigger] != null

    fun fire(trigger: String) {
        val action = on[trigger] ?: return

        if (!disabled) run(action, trigger)
    }

    fun bounds(): Rect? = coords?.takeIf { it.isAttached }?.boundsInRoot()

    private fun stopTimer() {
        timer?.cancel()
        timer = null
    }

    private fun startTimer(onFire: () -> Unit) {
        stopTimer()

        if (has("longPress") && !disabled) {
            timer = timers.set(options.longPressMs) {
                longFired = true
                onFire()
            }
        }
    }

    fun pointerDown(at: Offset, secondary: Boolean) {
        if (secondary) {
            ignoring = true
            fire("secondary")

            return
        }

        ignoring = false
        start = at
        longFired = false
        dragging = false
        startTimer { fire("longPress") }
    }

    // Returns true when the move belongs to a drag: the caller then keeps it from a parent that scrolls.
    fun pointerMove(at: Offset, slop: Float): Boolean {
        val from = start ?: return false

        if (ignoring || dragging) return dragging

        if ((at - from).getDistance() > slop) {
            stopTimer()

            if (has("drag") && !disabled) {
                dragging = true
                fire("drag")
            }
        }

        return dragging
    }

    fun pointerUp(at: Offset, slop: Float) {
        stopTimer()

        val from = start

        start = null

        if (ignoring || from == null) {
            ignoring = false

            return
        }

        val travel = at - from

        if (dragging) {
            dragging = false

            val root = coords?.takeIf { it.isAttached }?.localToRoot(at)
            val target = root?.let { drops.hit(it, this) }

            if (target != null) {
                target.fire("drop")

                return
            }
        }

        val swipe = swipeOf(travel.x, travel.y, options.swipeThreshold)

        when {
            swipe != null -> fire("swipe:$swipe")
            longFired -> longFired = false
            travel.getDistance() <= slop -> fire("press")
        }
    }

    fun pointerCancel() {
        stopTimer()
        start = null
        dragging = false
    }

    // The keys: the press keys, and the named keys of `key:<name>`. Returns true when the key was used.
    fun key(event: KeyEvent, native: Boolean): Boolean {
        val key = event.key

        if (event.type == KeyEventType.KeyUp) {
            if (!held.remove(key)) return false

            stopTimer()

            if (has("longPress") && key in PRESS_KEYS && !native) {
                if (longFired) longFired = false else fire("press")
            }

            return true
        }

        if (event.type != KeyEventType.KeyDown) return false

        var used = false

        if (key == Key.Menu && has("secondary")) {
            fire("secondary")
            used = true
        }

        if (key in PRESS_KEYS && !native && (has("press") || has("longPress"))) {
            used = true

            if (held.add(key)) {
                longFired = false

                if (has("longPress")) {
                    startTimer { fire("longPress") }
                } else {
                    fire("press")
                }
            }
        }

        for (name in on.keys) {
            if (name.startsWith("key:") && keyOfName(name.removePrefix("key:")) == key) {
                fire(name)
                used = true
            }
        }

        return used
    }

    private fun shown(coords: LayoutCoordinates): Boolean {
        if (!coords.isAttached) return false

        val box = coords.boundsInWindow()
        val window = coords.findRootCoordinates().size

        return box.width > 0f && box.height > 0f && box.overlaps(Rect(0f, 0f, window.width.toFloat(), window.height.toFloat()))
    }

    fun placed(coords: LayoutCoordinates) {
        this.coords = coords

        if (!seen && has("visible") && !disabled && shown(coords)) {
            seen = true
            fire("visible")
        }
    }

    fun sentinelPlaced(coords: LayoutCoordinates) {
        val now = has("nearEnd") && !disabled && shown(coords)

        if (now && !near) fire("nearEnd")

        near = now
    }

    fun clear() {
        stopTimer()
    }
}

// The pointer and the keys of the `on` triggers, and the semantic click of a screen reader.
internal fun Modifier.runeInteractions(interactor: Interactor, native: Boolean): Modifier = this
    .onGloballyPositioned { interactor.placed(it) }
    .onKeyEvent { interactor.key(it, native) }
    .pointerInput(interactor) {
        val slop = viewConfiguration.touchSlop

        awaitPointerEventScope {
            while (true) {
                val event = awaitPointerEvent()
                val change = event.changes.firstOrNull() ?: continue

                when (event.type) {
                    PointerEventType.Enter -> if (!change.pressed) interactor.fire("hover")

                    PointerEventType.Press ->
                        if (!change.isConsumed) interactor.pointerDown(change.position, event.buttons.isSecondaryPressed)

                    PointerEventType.Move -> if (interactor.pointerMove(change.position, slop)) change.consume()

                    PointerEventType.Release -> interactor.pointerUp(change.position, slop)

                    PointerEventType.Exit -> if (!change.pressed) interactor.pointerCancel()
                }
            }
        }
    }
    .semantics {
        if (interactor.has("press") && !interactor.disabled) {
            onClick {
                interactor.fire("press")
                true
            }
        }
    }

// The element at the end of a list: `nearEnd` runs when it comes into view.
internal fun Modifier.runeSentinel(interactor: Interactor): Modifier =
    this.onGloballyPositioned { interactor.sentinelPlaced(it) }
