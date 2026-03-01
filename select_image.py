import tkinter as tk
from tkinter import filedialog
from tkinter import messagebox
import shutil
import os

def main():
    root = tk.Tk()
    root.withdraw()
    
    # Make it appear on top of other windows
    root.attributes('-topmost', True)
    
    messagebox.showinfo(
        "Beneath the Surface - AI Assistant", 
        "Please select the vertical coral background image you just downloaded.\n\n"
        "(Check your 'Downloads' folder if you just saved it from the chat window!)",
        parent=root
    )

    file_path = filedialog.askopenfilename(
        initialdir=os.path.expanduser("~/Downloads"),
        title="Select Background Image",
        filetypes=[("Image files", "*.png *.jpg *.jpeg *.webp *.gif")],
        parent=root
    )

    if file_path:
        dest = os.path.join(os.getcwd(), "assets", "underwater_bg.jpg")
        try:
            shutil.copy(file_path, dest)
            messagebox.showinfo(
                "Success!", 
                f"Successfully updated the game background with your image!\n\n"
                f"You can now refresh the game or run 'npm start' to see it.", 
                parent=root
            )
            print("SUCCESS")
        except Exception as e:
            messagebox.showerror("Error", f"Could not copy file: {e}", parent=root)
            print("ERROR", e)
    else:
        print("CANCELLED")
        
    root.destroy()

if __name__ == "__main__":
    main()
