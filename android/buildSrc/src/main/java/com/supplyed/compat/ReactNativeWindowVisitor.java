package com.supplyed.compat;

import com.android.build.api.instrumentation.AsmClassVisitorFactory;
import com.android.build.api.instrumentation.ClassContext;
import com.android.build.api.instrumentation.ClassData;
import com.android.build.api.instrumentation.InstrumentationParameters;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.Label;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

/**
 * Android-only compatibility patch for the precompiled React Native 0.87.1 AAR.
 * Editing WindowUtil.kt in node_modules would not affect that AAR.
 * Preserve legacy behavior below API 35; use enforced edge-to-edge above it.
 * Remove when React Native ships equivalent platform guards.
 */
public abstract class ReactNativeWindowVisitor
        implements AsmClassVisitorFactory<InstrumentationParameters.None> {
    static final String WINDOW_UTIL = "com/facebook/react/views/view/WindowUtilKt";

    @Override
    public boolean isInstrumentable(ClassData data) {
        return data.getClassName().equals(WINDOW_UTIL.replace('/', '.'));
    }

    @Override
    public ClassVisitor createClassVisitor(ClassContext context, ClassVisitor next) {
        return patch(next);
    }

    static ClassVisitor patch(ClassVisitor next) {
        return new ClassVisitor(Opcodes.ASM9, next) {
            private int statusColors;
            private int navigationColors;
            private int visibilityGuards;

            @Override
            public MethodVisitor visitMethod(int access, String method, String descriptor,
                    String signature, String[] exceptions) {
                MethodVisitor delegate = super.visitMethod(access, method, descriptor, signature, exceptions);
                return new MethodVisitor(Opcodes.ASM9, delegate) {
                    @Override
                    public void visitMethodInsn(int opcode, String owner, String name,
                            String desc, boolean isInterface) {
                        if (method.equals("enableEdgeToEdge") && opcode == Opcodes.INVOKEVIRTUAL
                                && owner.equals("android/view/Window") && desc.equals("(I)V")
                                && (name.equals("setStatusBarColor") || name.equals("setNavigationBarColor"))) {
                            if (name.equals("setStatusBarColor")) statusColors++;
                            else navigationColors++;
                            // The stack contains [window, color]. Android 15+ supplies
                            // transparent bars; retain the setters only for older OSes.
                            Label legacy = new Label();
                            Label end = new Label();
                            super.visitFieldInsn(Opcodes.GETSTATIC, "android/os/Build$VERSION", "SDK_INT", "I");
                            super.visitIntInsn(Opcodes.BIPUSH, 35);
                            super.visitJumpInsn(Opcodes.IF_ICMPLT, legacy);
                            super.visitInsn(Opcodes.POP2);
                            super.visitJumpInsn(Opcodes.GOTO, end);
                            super.visitLabel(legacy);
                            super.visitMethodInsn(opcode, owner, name, desc, isInterface);
                            super.visitLabel(end);
                        } else {
                            super.visitMethodInsn(opcode, owner, name, desc, isInterface);
                        }
                    }

                    @Override
                    public void visitFieldInsn(int opcode, String owner, String name, String desc) {
                        if ((method.equals("statusBarHide") || method.equals("statusBarShow"))
                                && opcode == Opcodes.GETSTATIC && owner.equals(WINDOW_UTIL)
                                && name.equals("isEdgeToEdgeFeatureFlagOn") && desc.equals("Z")) {
                            visibilityGuards++;
                            // Always use RN's WindowInsetsControllerCompat branch on 35+.
                            // Its legacy branch assigns SHORT_EDGES / DEFAULT cutout modes.
                            Label legacy = new Label();
                            Label end = new Label();
                            super.visitFieldInsn(Opcodes.GETSTATIC, "android/os/Build$VERSION", "SDK_INT", "I");
                            super.visitIntInsn(Opcodes.BIPUSH, 35);
                            super.visitJumpInsn(Opcodes.IF_ICMPLT, legacy);
                            super.visitInsn(Opcodes.ICONST_1);
                            super.visitJumpInsn(Opcodes.GOTO, end);
                            super.visitLabel(legacy);
                            super.visitFieldInsn(opcode, owner, name, desc);
                            super.visitLabel(end);
                        } else {
                            super.visitFieldInsn(opcode, owner, name, desc);
                        }
                    }
                };
            }

            @Override
            public void visitEnd() {
                if (statusColors != 1 || navigationColors != 2 || visibilityGuards != 2) {
                    throw new IllegalStateException("React Native WindowUtil changed: review/remove the API 35 patch. "
                            + "Expected 1/2/2 patch sites, found " + statusColors + "/"
                            + navigationColors + "/" + visibilityGuards);
                }
                super.visitEnd();
            }
        };
    }
}
