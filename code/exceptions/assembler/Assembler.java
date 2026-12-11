package assembler;

import java.util.Scanner;
import logic.PresidentDatabase;
import userinterface.TextUserInterface;

public class Assembler {

    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        PresidentDatabase presidentDatabase = new PresidentDatabase();
        TextUserInterface textUserInterface = new TextUserInterface(scanner, presidentDatabase);
        textUserInterface.start(); // @main.start
    } // @main.end
}
