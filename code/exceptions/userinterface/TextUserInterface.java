package userinterface;

import entities.President;
import java.io.IOException;
import java.nio.file.NoSuchFileException;
import java.util.Scanner;
import logic.PresidentDatabase;

public class TextUserInterface {

    private final Scanner scanner;
    private final PresidentDatabase presidentDatabase;

    public TextUserInterface(Scanner scanner, PresidentDatabase presidentDatabase) {
        this.scanner = scanner;
        this.presidentDatabase = presidentDatabase;
    }

    public void start() {
        while (true) {
            System.out.println("Command (load, search, add, exit):"); // @start.prompt
            String command = scanner.nextLine(); // @start.read
            if (command.equals("exit")) {
                break; // @start.exit
            } else if (command.equals("load")) {
                load(); // @start.load
            } else if (command.equals("search")) {
                search(); // @start.search
            } else if (command.equals("add")) {
                addPresident(); // @start.add
            }
        }
    } // @start.end

    private void load() {
        System.out.println("File name:"); // @load.prompt
        String fileName = scanner.nextLine(); // @load.read
        try { // @load.try
            presidentDatabase.load(fileName); // @load.call
            System.out.println("Loaded " + presidentDatabase.size() + " presidents"); // @load.loaded
        } catch (NoSuchFileException e) { // @load.catchMissing
            System.out.println("File not found: " + fileName); // @load.missing
        } catch (IOException e) { // @load.catchIo
            System.out.println("Could not read " + fileName + ": " + e.getMessage()); // @load.io
        }
    } // @load.end

    private void search() {
        System.out.println("Name of the president:"); // @search.prompt
        String name = scanner.nextLine(); // @search.read
        President president = presidentDatabase.searchByName(name); // @search.call
        if (president == null) { // @search.if
            System.out.println("President not found"); // @search.notFound
        } else {
            System.out.println(president); // @search.found
        }
    } // @search.end

    private void addPresident() {
        System.out.println("Name:"); // @add.prompt
        String name = scanner.nextLine(); // @add.read
        int firstYear = readNumber("First year in office:"); // @add.first
        int lastYear = readNumber("Last year in office:"); // @add.last
        try { // @add.try
            President president = new President(name, firstYear, lastYear); // @add.new
            presidentDatabase.addPresident(president); // @add.add
            System.out.println("Added " + president); // @add.added
        } catch (IllegalArgumentException e) { // @add.catch
            System.out.println("Not added: " + e.getMessage()); // @add.notAdded
        }
    } // @add.end

    private int readNumber(String question) {
        while (true) {
            System.out.println(question); // @number.prompt
            try { // @number.try
                return Integer.parseInt(scanner.nextLine()); // @number.parse
            } catch (NumberFormatException e) { // @number.catch
                System.out.println("That is not a number, try again"); // @number.again
            }
        }
    }
}
